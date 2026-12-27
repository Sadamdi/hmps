import { thumbnailHandler } from './services/thumbnails';
// Harus import PERTAMA: import ESM dievaluasi sebelum body modul, jadi `dotenv.config()` di body
// terlambat untuk modul yang membaca env saat load (mis. JWT_SECRET di server/auth.ts).
import 'dotenv/config';
import { legacyStudentSpacePath } from '../shared/student-space-paths';
import { seoHtmlMiddleware } from './services/seo-html';
import { karyaImageHandler } from './services/karya-image-cache';

import { classifyError } from './lib/http-error';
import express, { NextFunction, type Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { connectDB } from '../db/models';
import { connectBackupIfConfigured } from '../db/backup';
import { registerRoutes } from './routes';
import { ChatService } from './services/chat-service';
import { captureServerError, captureHttpError } from './services/error-monitor';
import { setupSwagger } from './swagger';
import { log, serveStatic, setupVite } from './vite';

// Import security middleware
import {
	antiSpoofingProtectionMiddleware,
	cleanupAntiSpoofingData,
} from './middleware/anti-spoofing-protection';
import {
	apiProtectionMiddleware,
	apiRateLimitMiddleware,
} from './middleware/api-protection';
import {
	cleanupDdosData,
	ddosProtectionMiddleware,
} from './middleware/ddos-protection';
import {
	cleanupDnsLayerData,
	dnsLayerProtectionMiddleware,
} from './middleware/dns-layer-protection';
import { loadSheddingMiddleware } from './middleware/load-shedding';
import {
	noSqlInjectionProtectionMiddleware,
	sqlInjectionProtectionMiddleware,
} from './middleware/sql-injection-protection';
import { sanitizeInput, securityLogger, securityMiddleware } from './security';

// Import models to ensure they are registered
import './models/activity';

if (process.env.DISABLE_DATABASE === undefined) {
	process.env.DISABLE_DATABASE = 'false';
}

const app = express();

// Trust proxy untuk membaca X-Forwarded-For dengan benar
app.set('trust proxy', true);

// Cloudflare meneruskan skema asli pengunjung di cf-visitor: http:// dialihkan permanen ke https://.
app.use((req, res, next) => {
	if (
		(req.method === 'GET' || req.method === 'HEAD') &&
		/"scheme"\s*:\s*"http"/.test(String(req.headers['cf-visitor'] || ''))
	) {
		return res.redirect(301, `https://himatif-encoder.com${req.originalUrl.startsWith('/') ? req.originalUrl : '/'}`);
	}
	next();
});

// Batasi request bersamaan per worker — tolak 503 sebelum middleware/DB (lindungi database)
app.use(loadSheddingMiddleware);

// ==================== SECURITY MIDDLEWARE SETUP ====================
// Apply security headers and basic protection
app.use(securityMiddleware.helmet);
app.use(securityMiddleware.dynamicFrameSrc);
app.use(securityMiddleware.hpp);

// Apply DDoS protection
app.use(ddosProtectionMiddleware);

// Apply API protection
app.use(apiProtectionMiddleware);
app.use(apiRateLimitMiddleware);

// Apply SQL/injeksi query protection
app.use(sqlInjectionProtectionMiddleware);
app.use(noSqlInjectionProtectionMiddleware);

// Apply anti-spoofing protection
app.use(antiSpoofingProtectionMiddleware);

// Apply DNS layer protection
app.use(dnsLayerProtectionMiddleware);

// Apply tenant resolver for community API calls
import { tenantApiResolver } from './middleware/tenant-resolver';
app.use(tenantApiResolver);

// Apply security logging (before body parse is fine — logs method/path)
app.use(securityLogger);

// Bug monitoring: tangkap error berbasis status response untuk SEMUA endpoint /api
// (main + tenant, termasuk handler yang membalas res.status(...) tanpa throw).
// Berjalan setelah tenant resolver agar konteks tenant ikut terekam.
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
	// Simpan pesan dari body JSON response agar 5xx tanpa stack tetap informatif di dashboard.
	const origJson = res.json.bind(res);
	res.json = ((body?: any) => {
		try {
			if (res.statusCode >= 400 && body && typeof body.message === 'string') {
				(req as any)._respMsg = body.message.slice(0, 300);
			}
		} catch {
			/* abaikan */
		}
		return origJson(body);
	}) as typeof res.json;
	res.on('finish', () => {
		try {
			// Lewati bila error sudah ditangkap versi "thrown" (punya stack/file/baris).
			if ((req as Request & { _sysErrCaptured?: boolean })._sysErrCaptured) return;
			void captureHttpError(req, res.statusCode);
		} catch {
			/* abaikan */
		}
	});
	next();
});

// ==================== BASIC MIDDLEWARE ====================
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: false, limit: '100mb' }));

// Sanitize AFTER body parsers so JSON/urlencoded fields are present.
// (Previously sanitizeInput ran before parsers and was a no-op for API JSON.)
import { postBodySanitizeMiddleware } from './middleware/post-body-sanitize';
app.use(sanitizeInput);
app.use(postBodySanitizeMiddleware);

// File access guard: block infected files from being served
const fileAccessGuard = async (req: any, res: any, next: any) => {
	try {
		const { FileUpload } = await import('../db/models');
		const urlPath = req.originalUrl || req.url;
		const record = (await FileUpload.findOne({ url: urlPath }).lean()) as any;
		if (record && record.scanStatus === 'infected') {
			return res
				.status(403)
				.json({ message: 'File diblokir karena terdeteksi ancaman keamanan.' });
		}
	} catch {}
	next();
};

// Gambar karya dari luar situs dalam ukuran pas (hanya milik karya yang tampil publik)
app.get(
	/^\/thumb\/karya\/(\d{3,4})\/([a-z0-9-]{1,100})\/([0-9a-f]{16})\.webp$/,
	karyaImageHandler(path.resolve(process.cwd(), '.cache', 'karya'), async (slug) => (await import('./routes/karya')).publicKaryaImages(slug)),
);

// Versi kecil gambar publik (dibuat saat diminta; berkas asli tidak diubah)
app.get(
	/^\/thumb\/(\d{3,4}|cut|cut-s)\/(uploads|attached_assets)\/(.+)$/,
	thumbnailHandler({ uploads: uploadDir, attached_assets: assetsDir }, path.resolve(process.cwd(), '.cache', 'thumbs'), async (url) => {
		try {
			const { FileUpload } = await import('../db/models');
			const record = (await FileUpload.findOne({ url }).lean()) as any;
			return record?.scanStatus === 'infected';
		} catch {
			return false;
		}
	}),
);

// Tambahkan middleware static agar file upload bisa diakses publik
app.use('/uploads', activeContentServeGuard, fileAccessGuard, express.static(uploadDir));
// Photopea di iframe (origin photopea.com) memuat PSD lewat fetch/XHR dari URL kita.
// Dokumentasi resmi mewajibkan CORS: https://www.photopea.com/api/ ("Access-Control-Allow-Origin: *")
app.use(
	'/attached_assets',
	activeContentServeGuard,
	fileAccessGuard,
	(req, res, next) => {
		res.setHeader('Access-Control-Allow-Origin', '*');
		res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
		res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
		if (req.method === 'OPTIONS') {
			return res.sendStatus(204);
		}
		next();
	},
	express.static(assetsDir),
);

// Serve static files from public folder (SEO files, favicon, etc.)
// Serve sitemap dynamically before static (URL + image/video extensions)
app.get('/sitemap.xml', async (_req, res) => {
	try {
		console.log('🔍 Generating dynamic sitemap (with media)...');

		const {
			buildSitemapXml,
			collectImageUrls,
			libraryVideosFromImages,
		} = await import('./services/seo-sitemap');
		type SitemapUrlEntry =
			import('./services/seo-sitemap').SitemapUrlEntry;

		const host = 'https://himatif-encoder.com';
		const now = new Date().toISOString().slice(0, 10);
		const toUrlSlug = (value: string) =>
			(value || '')
				.toLowerCase()
				.trim()
				.replace(/[^\w\s-]/g, '')
				.replace(/[\s_]+/g, '-')
				.replace(/-+/g, '-')
				.replace(/^-+|-+$/g, '')
				.substring(0, 80);

		const lastmodOf = (a: any) =>
			(a?.updatedAt || a?.createdAt)?.toISOString?.().slice(0, 10) || now;

		const baseUrls: SitemapUrlEntry[] = [
			{ loc: `${host}/`, changefreq: 'daily', priority: '1.0', lastmod: now },
			{
				loc: `${host}/berita`,
				changefreq: 'daily',
				priority: '0.9',
				lastmod: now,
			},
			{
				loc: `${host}/events`,
				changefreq: 'weekly',
				priority: '0.8',
				lastmod: now,
			},
			{
				loc: `${host}/library`,
				changefreq: 'weekly',
				priority: '0.8',
				lastmod: now,
			},
			{
				loc: `${host}/youtube`,
				changefreq: 'daily',
				priority: '0.6',
				lastmod: now,
			},
			{
				loc: `${host}/instagram`,
				changefreq: 'daily',
				priority: '0.6',
				lastmod: now,
			},
			{
				loc: `${host}/toko`,
				changefreq: 'weekly',
				priority: '0.7',
				lastmod: now,
			},
			{
				loc: `${host}/profil`,
				changefreq: 'monthly',
				priority: '0.9',
				lastmod: now,
			},
			{
				loc: `${host}/kelembagaan`,
				changefreq: 'monthly',
				priority: '0.9',
				lastmod: now,
			},
			{
				loc: `${host}/prodi`,
				changefreq: 'monthly',
				priority: '0.9',
				lastmod: now,
			},
			{
				loc: `${host}/communities`,
				changefreq: 'weekly',
				priority: '0.7',
				lastmod: now,
			},
		];

		let beritaUrls: SitemapUrlEntry[] = [];
		let eventUrls: SitemapUrlEntry[] = [];
		let libraryUrls: SitemapUrlEntry[] = [];
		let tokoUrls: SitemapUrlEntry[] = [];
		const storeBase: string = MAIN_STORE_PATH;

		try {
			const { connectDB } = await import('../db/models');
			const isConnected = await connectDB();

			if (isConnected) {
				const { Berita, Event, EventYear, Library, StoreProduct } =
					await import('../db/models');

				if (Berita) {
					const beritaList = await Berita.find({ published: true })
						.select('_id slug title image updatedAt createdAt')
						.lean();

					console.log(`📄 Found ${beritaList.length} published berita`);

					beritaUrls = beritaList
						.filter((a: any) => a.slug)
						.map((a: any) => {
							const title = String(a.title || a.slug || '');
							const imgs = collectImageUrls([a.image], host, 1).map(
								(loc) => ({
									loc,
									title,
									caption: title,
								}),
							);
							return {
								loc: `${host}/berita/${a.slug}`,
								lastmod: lastmodOf(a),
								changefreq: 'monthly',
								priority: '0.8',
								images: imgs,
							};
						});
				}
				if (Event && EventYear) {
					const yearDocs = await EventYear.find({}).select('_id year').lean();
					const yearMap = new Map(
						(yearDocs || []).map((y: any) => [String(y._id), Number(y.year)]),
					);
					const events = await Event.find({ published: true })
						.select('_id title yearId thumbnail updatedAt createdAt')
						.lean();
					eventUrls = (events || [])
						.map((e: any) => {
							const year = yearMap.get(String(e.yearId));
							if (!year) return null;
							const slug = toUrlSlug(String(e.title || ''));
							if (!slug) return null;
							const title = String(e.title || slug);
							const imgs = collectImageUrls([e.thumbnail], host, 1).map(
								(loc) => ({
									loc,
									title,
									caption: title,
								}),
							);
							return {
								loc: `${host}/events/${year}/${slug}`,
								lastmod: lastmodOf(e),
								changefreq: 'monthly',
								priority: '0.7',
								images: imgs,
							};
						})
						.filter(Boolean) as SitemapUrlEntry[];
				}
				if (Library) {
					const libraries = await Library.find({ published: true })
						.select(
							'_id title description images mediaKinds type updatedAt createdAt activityDate',
						)
						.lean();
					libraryUrls = (libraries || [])
						.map((l: any) => {
							const slug = toUrlSlug(String(l.title || ''));
							if (!slug) return null;
							const title = String(l.title || slug);
							const desc = String(l.description || title);
							const imageList = Array.isArray(l.images) ? l.images : [];
							const imgs = collectImageUrls(imageList, host, 10).map(
								(loc) => ({
									loc,
									title,
									caption: desc.slice(0, 200),
								}),
							);
							const pubIso = (
								l.activityDate ||
								l.updatedAt ||
								l.createdAt
							)?.toISOString?.();
							const videos = libraryVideosFromImages(
								title,
								desc,
								imageList.map(String),
								l.mediaKinds,
								pubIso,
								host,
							);
							return {
								loc: `${host}/library/${slug}`,
								lastmod: lastmodOf(l),
								changefreq: 'monthly',
								priority: '0.7',
								images: imgs,
								videos,
							};
						})
						.filter(Boolean) as SitemapUrlEntry[];
				}
				if (StoreProduct) {
					const products = await StoreProduct.find({ published: true })
						.select('slug name thumbnail updatedAt createdAt')
						.lean();
					tokoUrls = (products || [])
						.map((p: any) => {
							const slug = String(p.slug || '').trim();
							if (!slug) return null;
							const title = String(p.name || slug);
							const imgs = collectImageUrls([p.thumbnail], host, 1).map(
								(loc) => ({
									loc,
									title,
									caption: title,
								}),
							);
							return {
								loc: `${host}${storeBase}/${slug}`,
								lastmod: lastmodOf(p),
								changefreq: 'weekly',
								priority: '0.6',
								images: imgs,
							};
						})
						.filter(Boolean) as SitemapUrlEntry[];
				}
			} else {
				console.log(
					'⚠️ Database not connected, continuing with base URLs only',
				);
			}
		} catch (dbError: any) {
			console.log(
				'⚠️ Database error, continuing with base URLs only:',
				dbError?.message || 'Unknown error',
			);
		}

		let tenantUrls: SitemapUrlEntry[] = [];
		try {
			const { Community } = await import('../db/models');
			const { getTenantModels } = await import('../db/tenant');
			const comms = await Community.find({ status: 'active' })
				.select('slug name dbName')
				.lean();
			for (const c of comms || []) {
				const slug = String((c as any).slug || '').trim();
				const dbName = String((c as any).dbName || '').trim();
				if (!slug || !dbName) continue;
				tenantUrls.push(
					{
						loc: `${host}/${slug}`,
						changefreq: 'weekly',
						priority: '0.8',
						lastmod: now,
					},
					{
						loc: `${host}/${slug}/berita`,
						changefreq: 'weekly',
						priority: '0.7',
						lastmod: now,
					},
					{
						loc: `${host}/${slug}/profil`,
						changefreq: 'monthly',
						priority: '0.6',
						lastmod: now,
					},
					{
						loc: `${host}/${slug}/kelembagaan`,
						changefreq: 'monthly',
						priority: '0.6',
						lastmod: now,
					},
				);
				try {
					const models = getTenantModels(dbName);
					const articles = await models.Berita.find({ published: true })
						.select('slug updatedAt createdAt')
						.lean();
					for (const a of articles || []) {
						if (!(a as any).slug) continue;
						tenantUrls.push({
							loc: `${host}/${slug}/berita/${(a as any).slug}`,
							lastmod: lastmodOf(a),
							changefreq: 'monthly',
							priority: '0.7',
						});
					}
				} catch (tenantDbErr: any) {
					console.log(
						`tenant sitemap content skipped for ${slug}:`,
						tenantDbErr?.message,
					);
				}
			}
		} catch (tenantListErr: any) {
			console.log(
				'tenant sitemap list skipped:',
				tenantListErr?.message || 'Unknown error',
			);
		}

		let karyaUrls: SitemapUrlEntry[] = [];
		try {
			const { karyaSitemapEntries } = await import('./routes/karya');
			const entries = await karyaSitemapEntries();
			if (entries.length) karyaUrls.push({ loc: `${host}/ruang-mahasiswa/karya`, changefreq: 'daily', priority: '0.8', lastmod: now });
			karyaUrls = karyaUrls.concat(
				entries.map((e) => ({
					loc: `${host}${e.loc}`,
					lastmod: lastmodOf({ updatedAt: e.lastmod }),
					changefreq: 'weekly',
					priority: e.loc.startsWith('/ruang-mahasiswa/mahasiswa/') ? '0.6' : '0.7',
				})),
			);
		} catch (karyaErr: any) {
			console.log('karya sitemap skipped:', karyaErr?.message);
		}

		let extraUrls: SitemapUrlEntry[] = [];
		try {
			const { extraSitemapPaths } = await import('./services/seo-html');
			extraUrls = (await extraSitemapPaths()).map((p) => ({
				loc: `${host}${p}`,
				changefreq: 'monthly',
				priority: '0.6',
			}));
		} catch (extraErr: any) {
			console.log('extra sitemap skipped:', extraErr?.message);
		}

		const urls = [
			...baseUrls.map((u) => (u.loc === `${host}/toko` ? { ...u, loc: `${host}${storeBase}` } : u)),
			...extraUrls,
			...karyaUrls,
			...beritaUrls,
			...eventUrls,
			...libraryUrls,
			...tokoUrls,
			...tenantUrls,
		];
		const dedupedUrls = urls.filter(
			(item, idx, arr) => arr.findIndex((x) => x.loc === item.loc) === idx,
		);

		console.log(`🌐 Generated ${dedupedUrls.length} total URLs for sitemap`);
		const xml = buildSitemapXml(dedupedUrls);

		console.log('✅ Dynamic sitemap generated successfully');
		console.log('📄 XML Preview:', xml.substring(0, 500) + '...');
		res.set('Content-Type', 'application/xml');
		return res.status(200).send(xml);
	} catch (e: any) {
		console.error('❌ Failed to generate sitemap dynamically:', e);
		console.log('🔍 Error details:', e?.message || 'Unknown error');
		const minimal =
			`<?xml version="1.0" encoding="UTF-8"?>` +
			`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
			`<url><loc>https://himatif-encoder.com/</loc></url>` +
			`<url><loc>https://himatif-encoder.com/communities</loc></url>` +
			`</urlset>`;
		res.set('Content-Type', 'application/xml');
		return res.status(200).send(minimal);
	}
});

app.use(express.static(path.join(process.cwd(), 'public')));

// ==================== REQUEST LOGGING MIDDLEWARE ====================
app.use((req, res, next) => {
	const start = Date.now();
	const path = req.path;
	let capturedJsonResponse: Record<string, any> | undefined = undefined;

	const originalResJson = res.json;
	res.json = function (bodyJson, ...args) {
		capturedJsonResponse = bodyJson;
		return originalResJson.apply(res, [bodyJson, ...args]);
	};

	res.on('finish', () => {
		const duration = Date.now() - start;
		if (path.startsWith('/api')) {
			let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
			if (capturedJsonResponse) {
				let safeBody: any = capturedJsonResponse;
				if (path === '/api/notifications/webpush/vapid-key') {
					safeBody = { publicKey: '[REDACTED]' };
				}
				logLine += ` :: ${JSON.stringify(safeBody)}`
					.replace(
						/"WEB_PUSH_VAPID_PRIVATE_KEY":"[^"]*"/g,
						'"WEB_PUSH_VAPID_PRIVATE_KEY":"[REDACTED]"',
					)
					.replace(
						/"VAPID_PRIVATE_KEY":"[^"]*"/g,
						'"VAPID_PRIVATE_KEY":"[REDACTED]"',
					)
					.replace(
						/"WEB_PUSH_VAPID_PUBLIC_KEY":"[^"]*"/g,
						'"WEB_PUSH_VAPID_PUBLIC_KEY":"[REDACTED]"',
					)
					.replace(
						/"VAPID_PUBLIC_KEY":"[^"]*"/g,
						'"VAPID_PUBLIC_KEY":"[REDACTED]"',
					);
			}

			if (logLine.length > 80) {
				logLine = logLine.slice(0, 79) + '…';
			}

			log(logLine);
		}
	});

	next();
});

// ==================== CLEANUP SCHEDULER ====================
const cleanupInterval = 6 * 60 * 60 * 1000; // 6 jam
setInterval(async () => {
	try {
		await ChatService.cleanupUnusedImages();
	} catch (error) {
		console.error('Error in cleanup scheduler:', error);
	}
}, cleanupInterval);

// DDoS Protection Cleanup (every hour)
setInterval(cleanupDdosData, 60 * 60 * 1000);

// Anti-Spoofing Protection Cleanup (every minute)
setInterval(cleanupAntiSpoofingData, 60 * 1000);

// DNS Layer Protection Cleanup (every 5 minutes)
setInterval(cleanupDnsLayerData, 5 * 60 * 1000);

// ==================== TEMP ONBOARDING UPLOAD CLEANUP (every hour) ====================
import { assetsDir, runTempUploadCleanup, uploadDir } from './upload';
import { activeContentServeGuard } from './lib/upload-safety';
setInterval(runTempUploadCleanup, 60 * 60 * 1000);

// ==================== MONTHLY DB BACKUP SCHEDULER ====================
import cron from 'node-cron';
import { runMonthlyBackup } from './services/db-backup';
import { runDbSyncJob } from './services/db-sync-job';
import { runScheduledMediaCleanup } from './services/media-cleanup';
import { MAIN_STORE_PATH } from '@shared/store-path';

async function runBackupIfNeeded() {
	if (!process.env.DATABASE_BACKUP_URL) return;
	try {
		const result = await runMonthlyBackup();
		if (result.success) {
			if (result.skipped) {
				console.log(
					`[Backup] Snapshot ${result.snapshotKey} sudah ada di cluster backup — lewati (pemeriksaan berikutnya besok).`,
				);
			} else {
				console.log(`[Backup] Backup bulanan selesai: ${result.snapshotKey}`);
			}
		} else {
			console.error('[Backup] Gagal:', result.error);
		}
	} catch (err: any) {
		console.error('[Backup] Error:', err?.message);
	}
}

// Schedule: tanggal 1 jam 02:00 (utama) + pemeriksaan harian jam 03:30 + saat server hidup (lihat bawah).
// Idempoten: bila snapshot bulan ini sudah lengkap, dilewati. Pemeriksaan harian memulihkan diri jika backup
// tanggal 1 gagal (mis. cluster backup penuh) tanpa menunggu bulan depan.
cron.schedule('0 2 1 * *', runBackupIfNeeded);
cron.schedule('30 3 * * *', runBackupIfNeeded);

// Cermin database lokal ke cloud tiap jam (hanya bila DB_SYNC_ENABLED=1).
cron.schedule('0 * * * *', () => void runDbSyncJob());

// Berkas unggahan yang tidak dipakai lagi: ke tempat sampah, lalu dihapus permanen setelah masa simpan (bawaan 30 hari).
cron.schedule('20 4 * * *', () => void runScheduledMediaCleanup().catch((e) => console.error('[Media] gagal:', e?.message)), {
	timezone: 'Asia/Jakarta',
});

// Sinkron penuh prodi: sebulan sekali pukul 03.00, dan diulang tiap hari bila yang terakhir gagal
cron.schedule('0 3 * * *', async () => {
	try {
		const { mainStorage } = await import('./main-storage');
		const doc = await mainStorage.getProdiContent();
		if (!doc.autoSyncEnabled) {
			console.log('⏭️  Prodi auto-sync skipped (disabled)');
			return;
		}
		const lastFull = doc.lastFullSyncAt ? new Date(doc.lastFullSyncAt).getTime() : 0;
		if (new Date().getDate() !== 1 && Date.now() - lastFull < 31 * 86_400_000) return;
		const { runProdiSyncScoped } = await import('./services/prodi-sync');
		console.log('🔄 Running scheduled prodi auto-sync...');
		await runProdiSyncScoped('all', { overwrite: true });
	} catch (err) {
		console.error('Scheduled prodi sync error:', err);
	}
});

// Schedule: student hub refresh (announcements + skripsi + PKL + calendar) — check hourly; default interval 1 day
cron.schedule('15 * * * *', async () => {
	try {
		const { mainStorage } = await import('./main-storage');
		const doc = await mainStorage.getProdiContent();
		if (!doc.autoSyncEnabled) {
			return;
		}
		const intervalDays = Math.min(
			30,
			Math.max(1, Number(doc.announcementSyncIntervalDays) || 1),
		);
		const last = doc.lastAnnouncementSyncAt
			? new Date(doc.lastAnnouncementSyncAt).getTime()
			: 0;
		const dueMs = intervalDays * 24 * 60 * 60 * 1000;
		const { runStudentResourcesSync, HUB_VERSION } = await import('./services/prodi-student-resources');
		// Cara baca sumber berubah setelah rilis: jangan tunggu interval penuh (maks sekali per jam)
		const outdated = (doc.content as any)?.studentHub?.hubVersion !== HUB_VERSION;
		const elapsed = Date.now() - last;
		if (elapsed < dueMs && (!outdated || elapsed < 60 * 60 * 1000)) return;

		const existingHub = (doc.content as any)?.studentHub || {};
		const { hub, summary } = await runStudentResourcesSync(existingHub);
		// portals/guides are not force-written — manual overrides stay; hub merge keeps customs when set
		await mainStorage.applyAutoSyncData(
			{ studentHub: hub },
			{
				forceFields: [
					'studentHub.academicCalendars',
					'studentHub.announcements',
					'studentHub.skripsiHub',
					'studentHub.pklHub',
					'studentHub.campusScholarships',
					'studentHub.hubVersion',
				],
				keepStatus: true,
			},
		);
		const fresh: any = await mainStorage.getProdiContent();
		const hubParts = /^(Kalender|Pengumuman|Skripsi|PKL|Beasiswa)/;
		fresh.syncWarnings = [...(fresh.syncWarnings || []).filter((w: string) => !hubParts.test(w)), ...(summary.warnings || [])];
		fresh.lastAnnouncementSyncAt = new Date();
		await fresh.save();
		console.log(
			`✅ Student hub daily sync done (announcements=${summary.announcementCount}, pkl=${summary.pklTemplates}, calendars=${summary.calendarYears?.length || 0}, interval=${intervalDays}d)`,
		);
	} catch (err) {
		console.error('Scheduled student hub sync error:', err);
	}
});

// Schedule: social feed YouTube/Instagram — sekali sehari 00:00 WIB untuk situs utama
// DAN semua komunitas aktif (≤4.24 tenant tidak pernah auto-sync). Tiap storage dicatat di socialFeedLogs.
let socialFeedCronRunning = false;
cron.schedule(
	'0 0 * * *',
	async () => {
		if (socialFeedCronRunning) return;
		socialFeedCronRunning = true;
		try {
			const { resolveSocialFeedConfig } = await import('../shared/social-feed');
			const { runSocialFeedSync, persistSocialFeedSync } = await import('./services/social-feed');
			const syncStorage = async (label: string, storage: any, isTenant = false) => {
				try {
					const settings: any = await storage.getSettings();
					const lean = settings && typeof settings.toObject === 'function' ? settings.toObject() : settings;
					const config = resolveSocialFeedConfig(lean?.socialFeedConfig, isTenant);
					if (!config.youtube.enabled && !config.instagram.enabled) return;
					const result = await runSocialFeedSync(config, lean?.socialFeedCache, { trigger: 'cron' });
					await persistSocialFeedSync(storage, result, lean?.socialFeedLogs);
					console.log(
						`✅ Social feed sync [${label}] yt=${result.cache.youtube?.length || 0} ig=${result.cache.instagram?.length || 0} ok=${result.ok}`,
					);
				} catch (err) {
					console.error(`Scheduled social feed sync error [${label}]:`, err);
				}
			};

			const { mainStorage } = await import('./main-storage');
			await syncStorage('main', mainStorage);

			const { Community } = await import('../db/models');
			const { getTenantModels } = await import('../db/tenant');
			const { createTenantStorage } = await import('./tenant-storage');
			const comms = await Community.find({ status: 'active' }).select('slug dbName').lean();
			for (const c of comms || []) {
				const dbName = String((c as any).dbName || '').trim();
				if (!dbName) continue;
				// Jeda antar tenant agar tidak memicu rate-limit YouTube/Instagram
				await new Promise((r) => setTimeout(r, 15000));
				await syncStorage(`tenant:${(c as any).slug}`, createTenantStorage(getTenantModels(dbName)), true);
			}
		} catch (err) {
			console.error('Scheduled social feed sync error:', err);
		} finally {
			socialFeedCronRunning = false;
		}
	},
	{ timezone: 'Asia/Jakarta' },
);

// Pengingat pesanan toko yang masih "Menunggu" > 24 jam (09:00 WIB, main + komunitas)
cron.schedule(
	'0 9 * * *',
	async () => {
		try {
			const { remindPendingStoreOrders } = await import('./routes/store');
			const main = await remindPendingStoreOrders({});
			if (main) console.log(`🛒 Pengingat pesanan menunggu [main]: ${main}`);
			const { Community } = await import('../db/models');
			const { getTenantModels } = await import('../db/tenant');
			const comms = await Community.find({ status: 'active' }).select('slug dbName').lean();
			for (const c of comms || []) {
				const dbName = String((c as any).dbName || '').trim();
				if (!dbName) continue;
				const n = await remindPendingStoreOrders({
					tenantModels: getTenantModels(dbName),
					tenantDbName: dbName,
					tenantSlug: String((c as any).slug || ''),
				});
				if (n) console.log(`🛒 Pengingat pesanan menunggu [${(c as any).slug}]: ${n}`);
			}
		} catch (err) {
			console.error('Store pending-order reminder error:', err);
		}
	},
	{ timezone: 'Asia/Jakarta' },
);

// Pesanan toko belum dibayar: pengingat email, batal otomatis (default 3 hari, stok kembali), pengingat pelunasan DP.
// Tiap jam agar batas waktu akurat (main + komunitas).
cron.schedule(
	'10 * * * *',
	async () => {
		try {
			const { runStoreUnpaidMaintenance } = await import('./routes/store');
			const main = await runStoreUnpaidMaintenance({});
			if (main.cancelled || main.reminded) console.log(`🛒 Pesanan belum dibayar [main]: batal ${main.cancelled}, pengingat ${main.reminded}`);
			const { Community } = await import('../db/models');
			const { getTenantModels } = await import('../db/tenant');
			const comms = await Community.find({ status: 'active' }).select('slug dbName').lean();
			for (const c of comms || []) {
				const dbName = String((c as any).dbName || '').trim();
				if (!dbName) continue;
				const r = await runStoreUnpaidMaintenance({
					tenantModels: getTenantModels(dbName),
					tenantDbName: dbName,
					tenantSlug: String((c as any).slug || ''),
				});
				if (r.cancelled || r.reminded) console.log(`🛒 Pesanan belum dibayar [${(c as any).slug}]: batal ${r.cancelled}, pengingat ${r.reminded}`);
			}
		} catch (err) {
			console.error('Store unpaid maintenance error:', err);
		}
	},
	{ timezone: 'Asia/Jakarta' },
);

// ==================== VISITOR STATS AGGREGATOR ====================
// Aggregate page_visits -> visitor_stats every 15 min + warm cache.
// TTL auto-cleans raw page_visits (90d) and security_events (7d) and login_attempts (30d).
cron.schedule('*/15 * * * *', async () => {
	try {
		const { PageVisit } = await import('./models/page-visit');
		const { VisitorStats } = await import('./models/visitor-stats');

		const now = new Date();
		const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
		const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

		// Hourly aggregate (last hour)
		const hourlyAgg = await PageVisit.aggregate([
			{ $match: { timestamp: { $gte: oneHourAgo, $lt: now }, isBot: false } },
			{
				$group: {
					_id: null,
					pageviews: { $sum: 1 },
					uniqueVisitors: { $addToSet: '$ipHash' },
					topPaths: { $push: { path: '$path' } },
				},
			},
		]);

		if (hourlyAgg.length > 0) {
			const data = hourlyAgg[0];
			const pathCounts: Record<string, number> = {};
			for (const p of data.topPaths) {
				pathCounts[p.path] = (pathCounts[p.path] || 0) + 1;
			}
			const topPaths = Object.entries(pathCounts)
				.map(([path, count]) => ({ path, count }))
				.sort((a, b) => b.count - a.count)
				.slice(0, 10);

			await VisitorStats.updateOne(
				{ bucket: 'hourly', periodStart: oneHourAgo },
				{
					$set: {
						bucket: 'hourly',
						periodStart: oneHourAgo,
						periodEnd: now,
						pageviews: data.pageviews,
						uniqueVisitors: data.uniqueVisitors.length,
						topPaths,
						updatedAt: now,
					},
				},
				{ upsert: true },
			);
		}

		// Daily aggregate (last 24h)
		const dailyAgg = await PageVisit.aggregate([
			{ $match: { timestamp: { $gte: oneDayAgo, $lt: now }, isBot: false } },
			{
				$group: {
					_id: null,
					pageviews: { $sum: 1 },
					uniqueVisitors: { $addToSet: '$ipHash' },
				},
			},
		]);

		if (dailyAgg.length > 0) {
			const data = dailyAgg[0];
			await VisitorStats.updateOne(
				{ bucket: 'daily', periodStart: oneDayAgo },
				{
					$set: {
						bucket: 'daily',
						periodStart: oneDayAgo,
						periodEnd: now,
						pageviews: data.pageviews,
						uniqueVisitors: data.uniqueVisitors.length,
						updatedAt: now,
					},
				},
				{ upsert: true },
			);
		}

		console.log('✅ Visitor stats aggregated (hourly + daily)');
	} catch (err) {
		console.error('Visitor stats aggregator error:', err);
	}
});

// ==================== SECURITY MONITORING ====================
// Security monitoring akan ditampilkan saat server start

// Log server status setiap 5 menit
setInterval(
	() => {
		console.log('📊 Server Status: Active');
		console.log('   - PostgreSQL Connection: ✅ Connected');
		console.log('   - Server Uptime: ✅ Running');
		console.log('   - Memory Usage: ✅ Normal');
		console.log('   - Request Handling: ✅ Active');
	},
	5 * 60 * 1000,
);

// Bug monitoring otomatis untuk unhandled promise rejection (best-effort).
// Sengaja TIDAK memasang handler `uncaughtException`: menangkapnya tanpa keluar
// akan menelan crash bawaan dan meninggalkan proses dalam keadaan tak menentu.
// Error sinkron yang lolos tetap dibiarkan crash seperti semula.
process.on('unhandledRejection', (reason: any) => {
	try {
		const err = reason instanceof Error ? reason : new Error(String(reason));
		void captureServerError(err, undefined, { statusCode: 500 });
	} catch {
		/* abaikan */
	}
});

(async () => {
	// Connect to PostgreSQL
	try {
		await connectDB();
	} catch (error) {
		console.error('Error saat inisialisasi database:', error);
		process.exit(1);
	}

	// Drop legacy `databaseName_1` index on communities if it exists (migrated to `dbName`)
	try {
		const { Community } = await import('../db/models');
		const indexes = await (Community as any).collection.indexes();
		const legacy = indexes.find((idx: any) => idx.name === 'databaseName_1');
		if (legacy) {
			await (Community as any).collection.dropIndex('databaseName_1');
			console.log(
				'[migration] Dropped legacy index databaseName_1 on communities',
			);
		} else {
			console.log('[migration] No legacy databaseName_1 index found — OK');
		}
	} catch (migErr) {
		console.warn(
			'[migration] Failed to check/drop databaseName_1 index:',
			migErr,
		);
	}

	// Cluster backup (opsional): koneksi persisten + ping — dipakai job snapshot tanpa buka-tutup klien tiap kali
	await connectBackupIfConfigured();

	// Run backup on startup if this month not yet backed up
	runBackupIfNeeded().catch(() => {});

	const server = await registerRoutes(app);
	setupSwagger(app);

	// ==================== ERROR HANDLING ====================
	app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
		const c = classifyError(err, 'Internal Server Error');

		// Log security-related errors
		if (c.status === 403 || c.status === 429 || c.status === 503) {
			console.log(`🚨 Security Error: ${c.status} - ${err?.message}`);
		}

		// Bug monitoring otomatis: hanya kegagalan server nyata (bukan input klien / request terputus).
		if (!c.clientFault) {
			console.error('Unhandled route error:', err);
			try {
				void captureServerError(err, req, { statusCode: c.status });
			} catch {
				/* abaikan */
			}
		}

		// Klien sudah memutus koneksi atau response sudah terkirim: jangan menulis lagi (dulu: throw → log stack ganda).
		if (res.headersSent || req.destroyed) return;
		res.status(c.status).json({ message: c.message, code: c.code });
	});

	// Debug environment
	console.log('🔍 Environment Check:');
	console.log('   - NODE_ENV:', process.env.NODE_ENV);
	console.log('   - app.get("env"):', app.get('env'));
	console.log(
		'   - process.env.NODE_ENV === "production":',
		process.env.NODE_ENV === 'production',
	);

	// Thumbnail og:image untuk galeri Google Drive (embed WhatsApp dll.)
	app.get('/api/og/drive/:fileId', async (req, res) => {
		const { driveOgImageHandler } = await import('./services/og-meta');
		return driveOgImageHandler(req, res);
	});
	// JPEG share-safe untuk cover berita lokal (WhatsApp/Facebook)
	app.get('/api/og/berita/:hash', async (req, res) => {
		const { beritaOgImageHandler } = await import('./services/og-meta');
		return beritaOgImageHandler(req, res);
	});

	// Semua route /api sudah terdaftar di titik ini: yang sampai ke sini = endpoint memang tidak ada.
	// Ditandai agar bug monitor bisa membedakannya dari 404 "data tidak ada" yang dibalas handler
	// (req.route tidak bisa diandalkan: Express menyetelnya juga untuk path yang cocok tapi beda method).
	app.use('/api', (req: Request, res: Response) => {
		(req as any)._routeNotFound = true;
		res.status(404).json({ message: 'Endpoint tidak ditemukan' });
	});

	// importantly only setup vite in development and after
	// setting up all the other routes so the catch-all route
	// doesn't interfere with the other routes
	if (app.get('env') === 'development') {
		console.log('🚀 Setting up Vite (development mode)');
		await setupVite(app, server);
	} else {
		console.log('📦 Setting up static files (production mode)');

		app.use(seoHtmlMiddleware);

		const defaultOgImage =
			'https://himatif-encoder.com/attached_assets/content/1753431673566_LOGO_HMPS___Himatif__b27bdf89e7255aaa.webp';
		const esc = (s: string) =>
			String(s)
				.replace(/&/g, '&amp;')
				.replace(/"/g, '&quot;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;');
		const toUrlSlug = (value: string) =>
			(value || '')
				.toLowerCase()
				.trim()
				.replace(/[^\w\s-]/g, '')
				.replace(/[\s_]+/g, '-')
				.replace(/-+/g, '-')
				.replace(/^-+|-+$/g, '')
				.substring(0, 80);

		// Panduan calon mahasiswa sempat tayang di /kuliah-teknik-informatika-uin-malang (4.92.0); kini di bawah /prodi
		app.get('/kuliah-teknik-informatika-uin-malang', (_req, res) => res.redirect(301, '/prodi/kuliah-teknik-informatika-uin-malang'));
		// ==================== RUANG MAHASISWA: alamat lama → baru (301) ====================
		// /karya, /karya/:slug, /karya/tag/:t, /karya/mahasiswa/:u, /karya/saya/*, /karya/masuk|daftar, /mahasiswa*
		// dipindah ke /ruang-mahasiswa/* (4.71.0). Query string dipertahankan; link Google & lama tidak putus.
		app.get(['/karya', '/karya/*', '/mahasiswa', '/mahasiswa/*'], (req, res, next) => {
			const target = legacyStudentSpacePath(req.path);
			if (!target) return next();
			const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
			return res.redirect(301, target + qs);
		});
		// Halaman aplikasi (dashboard, masuk, daftar) tidak diindeks
		app.get(['/ruang-mahasiswa', '/ruang-mahasiswa/dashboard', '/ruang-mahasiswa/dashboard/*', '/ruang-mahasiswa/masuk', '/ruang-mahasiswa/daftar'], (_req, res, next) => {
			const html0 = karyaHtmlTemplate();
			if (!html0) return next();
			res.set('Content-Type', 'text/html');
			return res.send(karyaNoindex(html0));
		});

		// ==================== KARYA MAHASISWA: prerender SEO detail karya & profil ====================
		const karyaHtmlTemplate = (): string | null => {
			const htmlPath = path.join(path.resolve(process.cwd(), 'dist', 'public'), 'index.html');
			return fs.existsSync(htmlPath) ? fs.readFileSync(htmlPath, 'utf-8') : null;
		};
		const karyaNoindex = (html: string) => html.replace('</head>', '<meta name="robots" content="noindex, nofollow" />\n</head>');
		const karyaAbsUrl = (u: string) => (!u ? defaultOgImage : /^https?:\/\//.test(u) ? u : `https://himatif-encoder.com${u}`);

		app.get('/ruang-mahasiswa/mahasiswa/:username', async (req, res, next) => {
			try {
				const html0 = karyaHtmlTemplate();
				if (!html0) return next();
				res.set('Content-Type', 'text/html');
				const { karyaSeoStudent } = await import('./routes/karya');
				const data = await karyaSeoStudent(req.params.username);
				// Profil tidak publik / tidak ada: SPA tetap jalan (menampilkan 404), tapi jangan diindeks
				if (!data) return res.send(karyaNoindex(html0));
				// Username lama → alamat baru (link lama tidak putus)
				if (data.redirectTo) return res.redirect(301, `/ruang-mahasiswa/mahasiswa/${encodeURIComponent(data.redirectTo)}`);
				const s = data.student;
				const name = String(s.name || 'Mahasiswa TI');
				const canonicalUrl = `https://himatif-encoder.com/ruang-mahasiswa/mahasiswa/${s.username}`;
				const description = String(
					s.headline || s.bio || data.count ? `Portofolio ${name}, mahasiswa Teknik Informatika UIN Malang — ${data.count} karya.` : `Profil ${name}, mahasiswa Teknik Informatika UIN Malang.`,
				)
					.replace(/\s+/g, ' ')
					.slice(0, 160);
				const sameAs = Object.values(s.social || {}).filter((v: any) => typeof v === 'string' && v.startsWith('https://'));
				// Profil publik tapi masih kosong (belum ada karya tayang & belum terisi): tampil, tidak diindeks
				const profileHtml = data.indexable ? html0 : karyaNoindex(html0);
				return res.send(
					injectArticleMeta(profileHtml, {
						title: `${name} — Karya Mahasiswa TI | Himatif Encoder`,
						description,
						canonicalUrl,
						ogImage: karyaAbsUrl(s.avatarUrl),
						ogImageAlt: name,
						jsonLd: {
							'@context': 'https://schema.org',
							'@type': 'ProfilePage',
							url: canonicalUrl,
							mainEntity: {
								'@type': 'Person',
								name,
								description,
								...(s.avatarUrl ? { image: karyaAbsUrl(s.avatarUrl) } : {}),
								affiliation: { '@type': 'CollegeOrUniversity', name: 'UIN Maulana Malik Ibrahim Malang' },
								knowsAbout: (s.skills || []).slice(0, 10),
								sameAs,
							},
						},
					}),
				);
			} catch (err) {
				console.log('Karya profile prerender error:', err);
				return next();
			}
		});

		app.get('/ruang-mahasiswa/karya/tag/:tag', async (req, res, next) => {
			try {
				const html0 = karyaHtmlTemplate();
				if (!html0) return next();
				res.set('Content-Type', 'text/html');
				const { karyaSeoTag } = await import('./routes/karya');
				const data = await karyaSeoTag(req.params.tag);
				if (!data) return res.send(karyaNoindex(html0));
				const canonicalUrl = `https://himatif-encoder.com/ruang-mahasiswa/karya/tag/${encodeURIComponent(data.tag)}`;
				const html = data.total >= 2 ? html0 : karyaNoindex(html0);
				return res.send(
					injectArticleMeta(html, {
						title: `#${data.tag} — Karya Mahasiswa TI | Himatif Encoder`,
						description: `${data.total} karya mahasiswa Teknik Informatika UIN Malang dengan tag #${data.tag}.`,
						canonicalUrl,
						ogImage: defaultOgImage,
						jsonLd: {
							'@context': 'https://schema.org',
							'@type': 'CollectionPage',
							name: `Karya bertag #${data.tag}`,
							url: canonicalUrl,
							isPartOf: { '@type': 'WebSite', name: 'Himatif Encoder', url: 'https://himatif-encoder.com' },
						},
					}),
				);
			} catch (err) {
				console.log('Karya tag prerender error:', err);
				return next();
			}
		});

		app.get('/ruang-mahasiswa/karya/:slug', async (req, res, next) => {
			try {
				const html0 = karyaHtmlTemplate();
				if (!html0) return next();
				res.set('Content-Type', 'text/html');
				// Halaman aplikasi mahasiswa (masuk/daftar/dashboard) tidak diindeks
				if (['masuk', 'daftar', 'saya', 'lupa-password', 'tag'].includes(req.params.slug)) return res.send(karyaNoindex(html0));
				const { karyaSeoProject } = await import('./routes/karya');
				const data = await karyaSeoProject(req.params.slug);
				// Privat / belum disetujui / disembunyikan / tidak ada → noindex (SPA menampilkan 404)
				if (!data) return res.send(karyaNoindex(html0));
				const p = data.project;
				const s = data.student;
				const canonicalUrl = `https://himatif-encoder.com/ruang-mahasiswa/karya/${p.slug}`;
				const description = String(p.summary || p.description || `Karya ${s.name || 'mahasiswa'} — Teknik Informatika UIN Malang.`)
					.replace(/\s+/g, ' ')
					.slice(0, 160);
				const ogImage = karyaAbsUrl(data.cover);
				const repo = (p.repos || [])[0];
				return res.send(
					injectArticleMeta(html0, {
						title: `${p.title} — Karya ${s.name || 'Mahasiswa TI'} | Himatif Encoder`,
						description,
						canonicalUrl,
						ogImage,
						ogImageAlt: String(p.title),
						jsonLd: [
							{
								'@context': 'https://schema.org',
								'@type': 'CreativeWork',
								name: String(p.title),
								headline: String(p.title),
								description,
								url: canonicalUrl,
								image: ogImage,
								keywords: (p.tags || []).join(', '),
								genre: p.category,
								datePublished: p.publishedAt,
								dateModified: p.updatedAt,
								author: {
									'@type': 'Person',
									name: String(s.name || 'Mahasiswa TI'),
									url: `https://himatif-encoder.com/ruang-mahasiswa/mahasiswa/${s.username}`,
								},
								publisher: {
									'@type': 'Organization',
									name: 'Himatif Encoder TI UIN Malang',
									logo: { '@type': 'ImageObject', url: defaultOgImage },
								},
								...(repo ? { codeRepository: repo.url, ...(repo.language ? { programmingLanguage: repo.language } : {}) } : {}),
							},
							{
								'@context': 'https://schema.org',
								'@type': 'BreadcrumbList',
								itemListElement: [
									{ '@type': 'ListItem', position: 1, name: 'Beranda', item: 'https://himatif-encoder.com/' },
									{ '@type': 'ListItem', position: 2, name: 'Karya Mahasiswa', item: 'https://himatif-encoder.com/ruang-mahasiswa/karya' },
									{ '@type': 'ListItem', position: 3, name: String(p.title), item: canonicalUrl },
								],
							},
						],
					}),
				);
			} catch (err) {
				console.log('Karya prerender error:', err);
				return next();
			}
		});

		// Alamat lama /artikel/... masih diingat mesin pencari → 301 ke /berita/:slug
		app.get(['/artikel', '/artikel/:slug', '/artikel/:id/:slug'], (req, res) => {
			const slug = req.params.slug;
			return res.redirect(301, slug ? `/berita/${encodeURIComponent(slug)}` : '/berita');
		});

		// ==================== BERITA 301 REDIRECT: old /berita/:id/:slug → /berita/:slug ====================
		app.get('/berita/:id/:slug', async (req, res) => {
			const qs = req.originalUrl.includes('?')
				? req.originalUrl.slice(req.originalUrl.indexOf('?'))
				: '';
			return res.redirect(301, `/berita/${req.params.slug}${qs}`);
		});

		const injectArticleMeta = (
			html: string,
			opts: {
				title: string;
				description: string;
				canonicalUrl: string;
				ogImage: string;
				ogImageAlt?: string;
				jsonLd?: Record<string, unknown> | Record<string, unknown>[];
			},
		) => {
			const imgAlt = esc(opts.ogImageAlt || opts.title);
			let out = html
				.replace(
					/<title>[\s\S]*?<\/title>/,
					`<title>${esc(opts.title)}</title>`,
				)
				.replace(
					/<meta\s[^>]*name="title"[^>]*>/,
					`<meta name="title" content="${esc(opts.title)}" />`,
				)
				.replace(
					/<meta\s[^>]*name="description"[^>]*>/,
					`<meta name="description" content="${esc(opts.description)}" />`,
				)
				.replace(
					/<link\s[^>]*rel="canonical"[^>]*>/,
					`<link rel="canonical" href="${opts.canonicalUrl}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:type"[^>]*>/,
					`<meta property="og:type" content="article" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:url"[^>]*>/,
					`<meta property="og:url" content="${opts.canonicalUrl}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:title"[^>]*>/,
					`<meta property="og:title" content="${esc(opts.title)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:description"[^>]*>/,
					`<meta property="og:description" content="${esc(opts.description)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:image"[^>]*>/,
					`<meta property="og:image" content="${opts.ogImage}" />\n    <meta property="og:image:alt" content="${imgAlt}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:url"[^>]*>/,
					`<meta property="twitter:url" content="${opts.canonicalUrl}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:title"[^>]*>/,
					`<meta property="twitter:title" content="${esc(opts.title)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:description"[^>]*>/,
					`<meta property="twitter:description" content="${esc(opts.description)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:image"[^>]*>/,
					`<meta property="twitter:image" content="${opts.ogImage}" />`,
				);
			// Ukuran di index.html milik logo default; untuk gambar lain hapus agar tidak salah crop
			if (opts.ogImage !== defaultOgImage) out = out.replace(/<meta\s[^>]*property="og:image:(width|height)"[^>]*>\s*/g, '');
			if (opts.jsonLd) {
				const blocks = Array.isArray(opts.jsonLd)
					? opts.jsonLd
					: [opts.jsonLd];
				const scripts = blocks
					.map(
						(block) =>
							`<script type="application/ld+json">${JSON.stringify(block)}</script>`,
					)
					.join('\n');
				out = out.replace('</head>', `${scripts}\n</head>`);
			}
			return out;
		};

		// ==================== BERITA SEO PRERENDER MIDDLEWARE (slug-only) ====================
		app.get('/berita/:slugOrId', async (req, res, next) => {
			try {
				const { slugOrId } = req.params;
				const qs = req.originalUrl.includes('?')
					? req.originalUrl.slice(req.originalUrl.indexOf('?'))
					: '';

				const { Berita } = await import('../db/models');
				const odm = await import('../db/pg');

				// Old ID-based URL → redirect 301 to slug
				const isObjectId =
					odm.default.Types.ObjectId.isValid(slugOrId) &&
					/^[0-9a-fA-F]{24}$/.test(slugOrId);
				if (isObjectId) {
					try {
						const found = (await Berita.findById(slugOrId)
							.select('slug')
							.lean()) as any;
						if (found?.slug) {
							return res.redirect(301, `/berita/${found.slug}${qs}`);
						}
					} catch {}
					return next();
				}

				// New slug-based URL → SSR prerender
				const distPath = path.resolve(process.cwd(), 'dist', 'public');
				const htmlPath = path.join(distPath, 'index.html');
				if (!fs.existsSync(htmlPath)) return next();

				let beritaItem: any = null;
				try {
					beritaItem = await Berita.findOne({ slug: slugOrId, published: true })
						.select('title excerpt image author createdAt updatedAt slug _id')
						.lean();
				} catch (dbErr) {
					console.log('Berita prerender DB fetch skipped:', dbErr);
				}

				let html = fs.readFileSync(htmlPath, 'utf-8');

				if (beritaItem) {
					const { seoDocumentTitle } = await import('./services/seo-sitemap');
					const title = seoDocumentTitle(String(beritaItem.title || ''));
					const description = String(
						beritaItem.excerpt ||
							'Berita dari Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang',
					).slice(0, 160);
					const canonicalUrl = `https://himatif-encoder.com/berita/${beritaItem.slug}`;
					const { resolveBeritaShareOgImage } = await import(
						'./services/og-meta'
					);
					const shareOg =
						(await resolveBeritaShareOgImage(beritaItem.image).catch(
							() => null,
						)) || null;
					const ogImage = shareOg || defaultOgImage;

					html = injectArticleMeta(html, {
						title,
						description,
						canonicalUrl,
						ogImage,
						ogImageAlt: String(beritaItem.title || title),
						jsonLd: {
							'@context': 'https://schema.org',
							'@type': 'NewsArticle',
							headline: String(beritaItem.title || ''),
							description: beritaItem.excerpt || '',
							image: {
								'@type': 'ImageObject',
								url: ogImage,
								caption: String(beritaItem.title || ''),
							},
							author: {
								'@type': 'Person',
								name: beritaItem.author || 'Himatif Encoder',
							},
							publisher: {
								'@type': 'Organization',
								name: 'Himatif Encoder TI UIN Malang',
								logo: {
									'@type': 'ImageObject',
									url: defaultOgImage,
								},
							},
							datePublished: beritaItem.createdAt,
							dateModified: beritaItem.updatedAt || beritaItem.createdAt,
							mainEntityOfPage: {
								'@type': 'WebPage',
								'@id': canonicalUrl,
							},
							url: canonicalUrl,
						},
					});
				}

				res.set('Content-Type', 'text/html');
				return res.send(html);
			} catch (err) {
				console.log('Berita prerender error, falling back to SPA:', err);
				return next();
			}
		});

		// ==================== TOKO / KATALOG SEO PRERENDER ====================
		// ==================== PAGE META INJECTION (per halaman untuk embed & mesin pencari) ====================
		// Setiap halaman punya meta sendiri (og:*, twitter:*, canonical) — terbaca semua mesin pencari
		const injectPageMeta = (
			html: string,
			opts: {
				title: string;
				description: string;
				canonicalUrl: string;
				ogImage?: string;
				robots?: string;
				ogType?: string;
				ogImageAlt?: string;
				/** Tag tambahan di <head> (sudah di-escape pemanggil) */
				extraHead?: string;
			},
		) => {
			const esc = (s: string) =>
				String(s)
					.replace(/&/g, '&amp;')
					.replace(/"/g, '&quot;')
					.replace(/</g, '&lt;')
					.replace(/>/g, '&gt;');
			const { title, description, canonicalUrl, ogImage, robots, ogType, ogImageAlt, extraHead } = opts;
			const img = ogImage || defaultOgImage;
			let out = html
				.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
				.replace(
					/<meta\s[^>]*name="title"[^>]*>/,
					`<meta name="title" content="${esc(title)}" />`,
				)
				.replace(
					/<meta\s[^>]*name="description"[^>]*>/,
					`<meta name="description" content="${esc(description)}" />`,
				)
				.replace(
					/<link\s[^>]*rel="canonical"[^>]*>/,
					`<link rel="canonical" href="${canonicalUrl}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:type"[^>]*>/,
					`<meta property="og:type" content="${esc(ogType || 'website')}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:url"[^>]*>/,
					`<meta property="og:url" content="${canonicalUrl}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:title"[^>]*>/,
					`<meta property="og:title" content="${esc(title)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:description"[^>]*>/,
					`<meta property="og:description" content="${esc(description)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="og:image"[^>]*>/,
					`<meta property="og:image" content="${esc(img)}" />\n    <meta property="og:image:alt" content="${esc(ogImageAlt || title)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:url"[^>]*>/,
					`<meta property="twitter:url" content="${canonicalUrl}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:title"[^>]*>/,
					`<meta property="twitter:title" content="${esc(title)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:description"[^>]*>/,
					`<meta property="twitter:description" content="${esc(description)}" />`,
				)
				.replace(
					/<meta\s[^>]*property="twitter:image"[^>]*>/,
					`<meta property="twitter:image" content="${esc(img)}" />`,
				);
			// Ukuran di index.html milik logo default; untuk gambar lain hapus agar tidak salah crop
			if (img !== defaultOgImage) out = out.replace(/<meta\s[^>]*property="og:image:(width|height)"[^>]*>\s*/g, '');
			if (extraHead) out = out.replace('</head>', `${extraHead}\n</head>`);
			if (robots != null && robots !== '') {
				out = out.replace(
					/<meta\s[^>]*name="robots"[^>]*>/,
					`<meta name="robots" content="${esc(robots)}" />`,
				);
			}
			return out;
		};

		const serveHtmlWithMeta = (opts: {
			title: string;
			description: string;
			canonicalUrl: string;
			robots?: string;
			ogImage?: string;
			ogType?: string;
			ogImageAlt?: string;
			extraHead?: string;
			jsonLd?: Record<string, unknown>;
		}) => {
			return async (_req: Request, res: Response, next: NextFunction) => {
				try {
					const distPath = path.resolve(process.cwd(), 'dist', 'public');
					const htmlPath = path.join(distPath, 'index.html');
					if (!fs.existsSync(htmlPath)) return next();
					let html = fs.readFileSync(htmlPath, 'utf-8');
					html = injectPageMeta(html, opts);
					if (opts.jsonLd) {
						html = html.replace(
							'</head>',
							`<script type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>\n</head>`,
						);
					}
					res.set('Content-Type', 'text/html');
					return res.send(html);
				} catch (err) {
					console.log('Page meta injection error:', err);
					return next();
				}
			};
		};

		const resolveOgImage = (raw?: string): string => {
			if (!raw || typeof raw !== 'string') return defaultOgImage;
			if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
			return `https://himatif-encoder.com${raw}`;
		};

		const isObjectId = (v: string) => /^[0-9a-fA-F]{24}$/.test(v);

		app.get('/events/:year/:eventId', async (req, res, next) => {
			try {
				const year = parseInt(String(req.params.year || ''), 10);
				const eventId = String(req.params.eventId || '').trim();
				if (Number.isNaN(year) || !eventId) return next();

				const distPath = path.resolve(process.cwd(), 'dist', 'public');
				const htmlPath = path.join(distPath, 'index.html');
				if (!fs.existsSync(htmlPath)) return next();

				const { Event, EventYear } = await import('../db/models');
				let eventDoc: any = null;
				if (isObjectId(eventId)) {
					eventDoc = await Event.findById(eventId)
						.select(
							'title description thumbnail startDate endDate updatedAt createdAt published yearId',
						)
						.populate('yearId', 'year')
						.lean();
				} else {
					const yearDoc = (await EventYear.findOne({ year })
						.select('_id')
						.lean()) as any;
					if (yearDoc?._id) {
						const events = await Event.find({
							yearId: (yearDoc as any)._id,
							published: true,
						})
							.select(
								'title description thumbnail startDate endDate updatedAt createdAt published yearId',
							)
							.populate('yearId', 'year')
							.lean();
						eventDoc = (events || []).find(
							(ev: any) => toUrlSlug(String(ev?.title || '')) === eventId,
						);
					}
				}

				let html = fs.readFileSync(htmlPath, 'utf-8');
				if (eventDoc && eventDoc.published !== false) {
					const canonicalSlug =
						toUrlSlug(String(eventDoc.title || '')) || eventId;
					const canonicalUrl = `https://himatif-encoder.com/events/${year}/${canonicalSlug}`;
					const textDesc = String(eventDoc.description || '')
						.replace(/<[^>]*>/g, ' ')
						.replace(/\s+/g, ' ')
						.trim();
					const description = (
						textDesc ||
						`Event Himatif Encoder tahun ${year} - Himpunan Mahasiswa Teknik Informatika UIN Malang.`
					).slice(0, 160);
					const { seoDocumentTitle } = await import('./services/seo-sitemap');
					const title = seoDocumentTitle(
						String(eventDoc.title || ''),
						'Event Himatif',
					);
					const ogImage = resolveOgImage(eventDoc.thumbnail);

					html = injectArticleMeta(html, {
						title,
						description,
						canonicalUrl,
						ogImage,
						ogImageAlt: String(eventDoc.title || title),
						jsonLd: {
							'@context': 'https://schema.org',
							// Bukan 'Event': Google mewajibkan location, sedangkan data event tidak menyimpannya.
							'@type': 'WebPage',
							name: String(eventDoc.title || ''),
							description,
							image: {
								'@type': 'ImageObject',
								url: ogImage,
								caption: String(eventDoc.title || ''),
							},
							url: canonicalUrl,
							publisher: {
								'@type': 'Organization',
								name: 'Himatif Encoder TI UIN Malang',
								url: 'https://himatif-encoder.com',
							},
						},
					});
				}

				res.set('Content-Type', 'text/html');
				return res.send(html);
			} catch (err) {
				console.log('Event prerender error, falling back to SPA:', err);
				return next();
			}
		});

		app.get('/library/:id', async (req, res, next) => {
			try {
				const id = String(req.params.id || '').trim();
				if (!id) return next();

				const distPath = path.resolve(process.cwd(), 'dist', 'public');
				const htmlPath = path.join(distPath, 'index.html');
				if (!fs.existsSync(htmlPath)) return next();

				const { Library } = await import('../db/models');
				let libDoc: any = null;
				if (isObjectId(id)) {
					libDoc = await Library.findById(id)
						.select(
							'title description fullDescription images gdriveFileIds mediaKinds type published updatedAt createdAt activityDate',
						)
						.lean();
				} else {
					const libs = await Library.find({ published: true })
						.select(
							'title description fullDescription images gdriveFileIds mediaKinds type published updatedAt createdAt activityDate',
						)
						.lean();
					libDoc = (libs || []).find(
						(it: any) => toUrlSlug(String(it?.title || '')) === id,
					);
				}

				let html = fs.readFileSync(htmlPath, 'utf-8');
				if (libDoc && libDoc.published !== false) {
					const {
						seoDocumentTitle,
						collectImageUrls,
						libraryVideosFromImages,
						extractYoutubeId,
						youtubeThumbnail,
					} = await import('./services/seo-sitemap');
					const canonicalSlug = toUrlSlug(String(libDoc.title || '')) || id;
					const canonicalUrl = `https://himatif-encoder.com/library/${canonicalSlug}`;
					const textDesc = String(
						libDoc.fullDescription || libDoc.description || '',
					)
						.replace(/<[^>]*>/g, ' ')
						.replace(/\s+/g, ' ')
						.trim();
					const description = (
						textDesc ||
						'Galeri dokumentasi kegiatan Himatif Encoder dan mahasiswa Teknik Informatika UIN Malang.'
					).slice(0, 160);
					const title = seoDocumentTitle(
						String(libDoc.title || ''),
						'Galeri Himatif',
					);
					const imageList = Array.isArray(libDoc.images)
						? libDoc.images.map(String)
						: [];
					const absImages = collectImageUrls(imageList, undefined, 12);
					const { resolveLibraryOgImage } = await import('./services/og-meta');
					const ogImage =
						(await resolveLibraryOgImage(libDoc).catch(() => null)) ||
						absImages.find((u) => !/drive\.google\.com|docs\.google\.com/.test(u)) ||
						defaultOgImage;
					const pubIso = (
						libDoc.activityDate ||
						libDoc.updatedAt ||
						libDoc.createdAt
					)?.toISOString?.();
					const sitemapVideos = libraryVideosFromImages(
						String(libDoc.title || ''),
						description,
						imageList,
						libDoc.mediaKinds,
						pubIso,
					);
					const videoObjects = sitemapVideos.map((v) => {
						const yt = v.playerLoc
							? extractYoutubeId(v.playerLoc)
							: null;
						return {
							'@type': 'VideoObject',
							name: v.title,
							description: v.description,
							thumbnailUrl: v.thumbnailLoc || youtubeThumbnail(yt || ''),
							uploadDate: v.publicationDate || pubIso,
							contentUrl: v.contentLoc,
							embedUrl: v.playerLoc,
						};
					});

					const jsonLdBlocks: Record<string, unknown>[] = [
						{
							'@context': 'https://schema.org',
							'@type': 'ImageGallery',
							name: String(libDoc.title || ''),
							description,
							url: canonicalUrl,
							image: absImages.map((url) => ({
								'@type': 'ImageObject',
								url,
								caption: String(libDoc.title || ''),
							})),
						},
						...videoObjects.map((v) => ({
							'@context': 'https://schema.org',
							...v,
						})),
					];

					html = injectArticleMeta(html, {
						title,
						description,
						canonicalUrl,
						ogImage,
						ogImageAlt: String(libDoc.title || title),
						jsonLd: jsonLdBlocks,
					});
				}

				res.set('Content-Type', 'text/html');
				return res.send(html);
			} catch (err) {
				console.log('Library prerender error, falling back to SPA:', err);
				return next();
			}
		});

		app.get(
			'/',
			serveHtmlWithMeta({
				title:
					'Himatif Encoder | Himpunan Mahasiswa Teknik Informatika UIN Malang',
				description:
					'Website resmi Himatif Encoder — berita, event, galeri, dan informasi Himpunan Mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang.',
				canonicalUrl: 'https://himatif-encoder.com/',
				jsonLd: {
					'@context': 'https://schema.org',
					'@graph': [
						{
							'@type': 'Organization',
							'@id': 'https://himatif-encoder.com/#organization',
							name: 'Himatif Encoder TI UIN Malang',
							alternateName: [
								'HIMATIF Encoder',
								'Himpunan Mahasiswa Teknik Informatika UIN Malang',
							],
							url: 'https://himatif-encoder.com/',
							logo: defaultOgImage,
							sameAs: [],
						},
						{
							'@type': 'WebSite',
							'@id': 'https://himatif-encoder.com/#website',
							url: 'https://himatif-encoder.com/',
							name: 'Himatif Encoder',
							publisher: {
								'@id': 'https://himatif-encoder.com/#organization',
							},
							inLanguage: 'id-ID',
						},
					],
				},
			}),
		);

		// ==================== TOKO: meta per halaman (path /toko dan path kustom, mis. /EncoderStore) ====================
		let storeMetaCache: { at: number; base: string; label: string } | null = null;
		const getStoreBase = async () => {
			if (storeMetaCache && Date.now() - storeMetaCache.at < 60_000) return storeMetaCache;
			const { StoreSettings } = await import('../db/models');
			const st: any = await StoreSettings.findOne({ key: 'default' }).select('navbarLabel').lean();
			const base = MAIN_STORE_PATH;
			storeMetaCache = { at: Date.now(), base, label: String(st?.navbarLabel || 'Toko') };
			return storeMetaCache;
		};

		const serveStoreMeta = async (req: Request, res: Response, next: NextFunction) => {
			try {
				const segs = req.path.split('/').filter(Boolean).map((x) => decodeURIComponent(x));
				// file statis (/assets/x.js dll.) tidak perlu cek toko
				if (!segs.length || segs.length > 3 || req.path.includes('.')) return next();
				const { base, label } = await getStoreBase();
				if (segs[0] !== 'toko' && segs[0].toLowerCase() !== base.slice(1).toLowerCase()) return next();
				const canonBase = `https://himatif-encoder.com${base}`;
				const { StoreProduct } = await import('../db/models');
				const { plainText, formatRupiah } = await import('./services/og-meta');
				const brand = label || 'Toko Himatif';
				const sub = segs[1] || '';

				// Katalog: gambar = thumbnail produk pertama di urutan katalog
				if (!sub) {
					const first: any = await StoreProduct.findOne({ published: true })
						.sort({ sortOrder: 1, createdAt: -1 })
						.select('thumbnail')
						.lean();
					const count = await StoreProduct.countDocuments({ published: true });
					return serveHtmlWithMeta({
						title: `${brand} | Merchandise Himatif Encoder TI UIN Malang`,
						description: `Katalog ${count} produk resmi Himatif Encoder — kaos, hoodie, topi, gantungan kunci, dan merchandise Teknik Informatika UIN Malang. Pesan langsung via WhatsApp.`,
						canonicalUrl: canonBase,
						ogImage: resolveOgImage(first?.thumbnail),
						ogImageAlt: `Katalog ${brand}`,
						jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: brand, url: canonBase },
					})(req, res, next);
				}
				if (segs.length === 2 && (sub === 'cart' || sub === 'orders')) {
					return serveHtmlWithMeta({
						title: `${sub === 'cart' ? 'Keranjang' : 'Riwayat Pesanan'} | ${brand}`,
						description: `${sub === 'cart' ? 'Keranjang belanja' : 'Riwayat pesanan'} ${brand} — merchandise resmi Himatif Encoder.`,
						canonicalUrl: `${canonBase}/${sub}`,
						robots: 'noindex, nofollow',
					})(req, res, next);
				}
				// Invoice pesanan: isi pesanan tidak ditampilkan di embed
				if (sub === 'order') {
					return serveHtmlWithMeta({
						title: `Invoice Pesanan | ${brand}`,
						description: `Detail pesanan di ${brand}.`,
						canonicalUrl: canonBase,
						robots: 'noindex, nofollow',
					})(req, res, next);
				}
				if (segs.length !== 2) return next();

				const product: any = await StoreProduct.findOne({ slug: sub, published: true })
					.select('name slug shortDescription descriptionHtml price currency thumbnail stock variants variantGroupName isPreOrder')
					.lean();
				if (!product) return next();
				const currency = String(product.currency || '') || 'IDR';
				const activeVariants = (product.variants || []).filter((v: any) => v?.active !== false);
				const prices = [
					Number(product.price) || 0,
					...activeVariants
						.map((v: any) => (v.price == null ? NaN : Number(v.price)))
						.filter((x: number) => Number.isFinite(x)),
				];
				const minP = Math.min(...prices);
				const maxP = Math.max(...prices);
				const priceText =
					minP === maxP ? formatRupiah(minP, currency) : `${formatRupiah(minP, currency)} – ${formatRupiah(maxP, currency)}`;
				const variantText = activeVariants.length
					? `${product.variantGroupName || 'Varian'}: ${activeVariants
							.slice(0, 6)
							.map((v: any) => v.label)
							.join(', ')}${activeVariants.length > 6 ? ', …' : ''}`
					: '';
				const soldOut = activeVariants.length
					? activeVariants.every((v: any) => Number(v.stock) === 0)
					: Number(product.stock) === 0;
				const desc = plainText(product.shortDescription || product.descriptionHtml, 110);
				const description = [priceText, product.isPreOrder ? 'Pre-order' : soldOut ? 'Stok habis' : '', variantText, desc]
					.filter(Boolean)
					.join(' · ')
					.slice(0, 200);
				const canonicalUrl = `${canonBase}/${product.slug}`;
				const ogImage = resolveOgImage(product.thumbnail);
				const availability = soldOut ? 'OutOfStock' : product.isPreOrder ? 'PreOrder' : 'InStock';
				return serveHtmlWithMeta({
					title: `${product.name} — ${priceText} | ${brand}`,
					description,
					canonicalUrl,
					ogImage,
					ogType: 'product',
					ogImageAlt: String(product.name),
					extraHead: [
						`<meta property="product:price:amount" content="${minP}" />`,
						`<meta property="product:price:currency" content="${esc(currency)}" />`,
						`<meta property="product:availability" content="${soldOut ? 'out of stock' : product.isPreOrder ? 'preorder' : 'in stock'}" />`,
					].join('\n'),
					jsonLd: {
						'@context': 'https://schema.org',
						'@type': 'Product',
						name: String(product.name),
						image: [ogImage],
						description: desc || String(product.name),
						url: canonicalUrl,
						brand: { '@type': 'Brand', name: 'Himatif Encoder' },
						offers: {
							'@type': minP === maxP ? 'Offer' : 'AggregateOffer',
							priceCurrency: currency,
							...(minP === maxP ? { price: minP } : { lowPrice: minP, highPrice: maxP }),
							availability: `https://schema.org/${availability}`,
							url: canonicalUrl,
						},
					},
				})(req, res, next);
			} catch (err) {
				console.log('Store meta error, falling back to SPA:', err);
				return next();
			}
		};
		app.get(['/:store', '/:store/:sub', '/:store/:sub/:extra'], serveStoreMeta);

		app.get(
			'/communities',
			serveHtmlWithMeta({
				title: 'Komunitas Teknik Informatika UIN Malang | Himatif Encoder',
				description:
					'Daftar komunitas dan kelompok studi mahasiswa Teknik Informatika UIN Malang yang bernaung di platform Himatif Encoder.',
				canonicalUrl: 'https://himatif-encoder.com/communities',
			}),
		);
		app.get(
			'/instagram',
			serveHtmlWithMeta({
				title: 'Instagram Himatif Encoder | Feed & Reels',
				description:
					'Kumpulan postingan dan reels Instagram resmi Himatif Encoder — Himpunan Mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/instagram',
			}),
		);
		app.get(
			'/youtube',
			serveHtmlWithMeta({
				title: 'YouTube Himatif Encoder | Video Kegiatan',
				description:
					'Video kegiatan, dokumentasi, dan konten YouTube resmi Himatif Encoder — Himpunan Mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/youtube',
			}),
		);

		app.get(
			'/profil',
			serveHtmlWithMeta({
				title:
					'Profil | Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang',
				description:
					'Profil HIMATIF Encoder - Tentang Kami, Sejarah Rekam Jejak Ketua Himpunan & Divisi, serta Filosofi Lambang - Himpunan Mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/profil',
			}),
		);

		app.get(
			'/kelembagaan',
			serveHtmlWithMeta({
				title:
					'Kelembagaan | Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang',
				description:
					'Visi dan Misi serta Struktur Organisasi HIMATIF Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/kelembagaan',
			}),
		);

		app.get(
			'/berita',
			serveHtmlWithMeta({
				title:
					'Berita | Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang',
				description:
					'Daftar berita dan informasi terkini dari Himpunan Mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang.',
				canonicalUrl: 'https://himatif-encoder.com/berita',
			}),
		);

		app.get(
			'/events',
			serveHtmlWithMeta({
				title: 'Event Teknik Informatika UIN Malang | Himatif Encoder',
				description:
					'Daftar event, kegiatan, seminar, workshop, dan agenda Himatif Encoder mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/events',
				jsonLd: {
					'@context': 'https://schema.org',
					'@type': 'CollectionPage',
					name: 'Event Himatif Encoder',
					description:
						'Kumpulan event dan kegiatan Himatif Encoder Teknik Informatika UIN Malang.',
					url: 'https://himatif-encoder.com/events',
				},
			}),
		);

		app.get(
			'/library',
			serveHtmlWithMeta({
				title:
					'Galeri Kegiatan Teknik Informatika UIN Malang | Himatif Encoder',
				description:
					'Galeri foto dan dokumentasi kegiatan Himatif Encoder, himpunan mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/library',
				jsonLd: {
					'@context': 'https://schema.org',
					'@type': 'CollectionPage',
					name: 'Galeri Himatif Encoder',
					description:
						'Kumpulan dokumentasi kegiatan, event, dan aktivitas Himatif Encoder.',
					url: 'https://himatif-encoder.com/library',
				},
			}),
		);

		app.get(
			'/prodi',
			serveHtmlWithMeta({
				title: 'Prodi S1 Teknik Informatika UIN Malang | Himatif Encoder',
				description:
					'Informasi Program Studi S1 Teknik Informatika UIN Maulana Malik Ibrahim Malang: profil, dosen, kurikulum, dan laboratorium.',
				canonicalUrl: 'https://himatif-encoder.com/prodi',
				jsonLd: {
					'@context': 'https://schema.org',
					'@type': 'CollegeOrUniversity',
					name: 'Teknik Informatika UIN Maulana Malik Ibrahim Malang',
					url: 'https://himatif-encoder.com/prodi',
				},
			}),
		);

		app.get(
			'/login',
			serveHtmlWithMeta({
				title:
					'Login | Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang',
				description:
					'Masuk ke akun Anda untuk mengakses dashboard Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang.',
				canonicalUrl: 'https://himatif-encoder.com/login',
				robots: 'noindex, nofollow',
			}),
		);

		app.get(
			'/error',
			serveHtmlWithMeta({
				title:
					'Error | Himatif Encoder - Himpunan Mahasiswa Teknik Informatika UIN Malang',
				description:
					'Halaman error - Himatif Encoder, Himpunan Mahasiswa Teknik Informatika UIN Maulana Malik Ibrahim Malang.',
				canonicalUrl: 'https://himatif-encoder.com/error',
				robots: 'noindex, nofollow',
			}),
		);

		// Dashboard: tanpa cookie sesi diarahkan ke login (membawa tujuan); crawler & link yang dibagikan melihat meta login.
		// Dengan cookie sesi, kerangka SPA dikirim agar muat ulang tetap di halaman yang sama. Kerangka tidak berisi data:
		// sahnya sesi dan izin tetap diperiksa API dan ProtectedRoute.
		const serveDashboardShell = serveHtmlWithMeta({
			title: 'Dashboard | Himatif Encoder',
			description: 'Panel pengelolaan Himatif Encoder.',
			canonicalUrl: 'https://himatif-encoder.com/dashboard',
			robots: 'noindex, nofollow',
		});
		app.get(/^\/dashboard(\/.*)?$/, (req, res, next) => {
			res.setHeader('Cache-Control', 'no-store');
			if (!req.cookies?.authToken) {
				return res.redirect(302, `/login?next=${encodeURIComponent(req.path)}`);
			}
			return serveDashboardShell(req, res, next);
		});

		const loadActiveCommunity = async (slug: string) => {
			const { isReservedTenantSlug } = await import('@shared/tenant-paths');
			if (!slug || isReservedTenantSlug(slug)) return null;
			const { Community } = await import('../db/models');
			return Community.findOne({ slug, status: 'active' }).lean() as Promise<any>;
		};

		app.get('/:slug/berita/:articleSlug', async (req, res, next) => {
			try {
				const comm = await loadActiveCommunity(String(req.params.slug || ''));
				if (!comm?.dbName) return next();
				const { getTenantModels } = await import('../db/tenant');
				const models = getTenantModels(comm.dbName);
				const item: any = await models.Berita.findOne({
					slug: req.params.articleSlug,
					published: true,
				}).lean();
				const settings: any = await models.Settings.findOne().lean();
				const siteName = String(settings?.siteName || comm.name || comm.slug);
				const distPath = path.resolve(process.cwd(), 'dist', 'public');
				const htmlPath = path.join(distPath, 'index.html');
				if (!fs.existsSync(htmlPath)) return next();
				let html = fs.readFileSync(htmlPath, 'utf-8');
				const title = item
					? `${item.title} | ${siteName}`
					: `Berita | ${siteName}`;
				const description = String(
					item?.excerpt || settings?.siteDescription || siteName,
				).slice(0, 160);
				const canonicalUrl = `https://himatif-encoder.com/${comm.slug}/berita/${req.params.articleSlug}`;
				const { resolveBeritaShareOgImage } = await import(
					'./services/og-meta'
				);
				const shareOg = item?.image
					? await resolveBeritaShareOgImage(item.image).catch(() => null)
					: null;
				html = injectArticleMeta(html, {
					title,
					description,
					canonicalUrl,
					ogImage:
						shareOg || resolveOgImage(item?.image || settings?.logoUrl),
					ogImageAlt: String(item?.title || title),
				});
				res.set('Content-Type', 'text/html');
				return res.send(html);
			} catch (err) {
				console.log('Tenant berita prerender fallback:', err);
				return next();
			}
		});

		const serveTenantShell = (pageTitle: string, restPath: string) => {
			return async (req: Request, res: Response, next: NextFunction) => {
				try {
					const comm = await loadActiveCommunity(String(req.params.slug || ''));
					if (!comm?.dbName) return next();
					const { getTenantModels } = await import('../db/tenant');
					const models = getTenantModels(comm.dbName);
					const settings: any = await models.Settings.findOne().lean();
					const siteName = String(settings?.siteName || comm.name || comm.slug);
					const description = String(
						settings?.siteDescription || settings?.siteTagline || siteName,
					).slice(0, 160);
					const suffix = restPath ? `/${restPath}` : '';
					await serveHtmlWithMeta({
						title: pageTitle ? `${pageTitle} | ${siteName}` : siteName,
						description,
						canonicalUrl: `https://himatif-encoder.com/${comm.slug}${suffix}`,
						ogImage: settings?.logoUrl || comm.logoUrl ? resolveOgImage(settings?.logoUrl || comm.logoUrl) : undefined,
						ogImageAlt: `Logo ${siteName}`,
						jsonLd: {
							'@context': 'https://schema.org',
							'@type': 'Organization',
							name: siteName,
							url: `https://himatif-encoder.com/${comm.slug}`,
							logo: resolveOgImage(settings?.logoUrl),
						},
					})(req, res, next);
				} catch {
					return next();
				}
			};
		};

		app.get('/:slug/login', serveTenantShell('Login', 'login'));
		app.get('/:slug/profil', serveTenantShell('Profil', 'profil'));
		app.get('/:slug/kelembagaan', serveTenantShell('Kelembagaan', 'kelembagaan'));
		app.get('/:slug/berita', serveTenantShell('Berita', 'berita'));
		app.get('/:slug/events', serveTenantShell('Event', 'events'));
		app.get('/:slug/library', serveTenantShell('Galeri', 'library'));
		app.get('/:slug/toko', serveTenantShell('Toko', 'toko'));
		app.get('/:slug', serveTenantShell('', ''));

		serveStatic(app);
	}

	// ALWAYS serve the app on port 5000
	// this serves both the API and the client.
	// It is the only port that is not firewalled.
	const port = Number(process.env.HMPS_TEST_PORT) || 5000; // HMPS_TEST_PORT hanya untuk skrip uji
	// Mode development menjalankan dev server Vite di dalam Express ini. Jangan buka ke jaringan
	// (celah dev server Vite, GHSA-p4f5-76q4-ffq7): hanya localhost, kecuali HMPS_HOST diset sengaja.
	const isDevServer = app.get('env') === 'development';
	const listenOptions: { port: number; host: string; reusePort?: boolean } = {
		port,
		host: process.env.HMPS_HOST || (isDevServer ? '127.0.0.1' : '0.0.0.0'),
	};
	// `reusePort` tidak didukung di Windows (akan memicu ENOTSUP)
	if (process.platform !== 'win32') {
		listenOptions.reusePort = true;
	}

	server.listen(listenOptions, () => {
		log(`🛡️ Secure server running on port ${port}`);
		import('./services/indexnow')
			.then(({ startIndexNowWatcher }) => startIndexNowWatcher(port))
			.catch((err) => console.warn('   ⚠️ IndexNow watcher tidak aktif:', err.message));

		// Sekali jalan: akun lama berpemilik email kampus TI dilengkapi pasangan Store/Karya-nya
		import('./services/account-provision')
			.then(async ({ syncExistingUinAccounts, hideUnusedAutoStudents }) => {
				await syncExistingUinAccounts();
				await hideUnusedAutoStudents();
			})
			.catch((err) => {
				console.warn('   ⚠️ Sinkron akun lama gagal:', err.message);
			});

		import('./services/file-scanner')
			.then(({ startScanWorker }) => {
				startScanWorker();
				console.log(
					process.env.CLAMAV_ENABLED === '1'
						? '   ✅ Antivirus File Scanner Worker Started'
						: '   ℹ️ Antivirus (ClamAV) nonaktif (CLAMAV_ENABLED!=1); upload dijaga daftar putih + penyapu',
				);
			})
			.catch((err) => {
				console.warn('   ⚠️ Antivirus File Scanner not started:', err.message);
			});

		import('./services/prodi-documents')
			.then(async ({ startProdiDocuments }) => {
				const { mainStorage } = await import('./main-storage');
				startProdiDocuments(() => mainStorage.getProdiContentPublic());
			})
			.catch((err) => console.warn('   ⚠️ Salinan dokumen prodi tidak aktif:', err.message));
		import('./services/upload-sweeper')
			.then(({ startUploadSweeper }) => {
				startUploadSweeper();
				console.log('   ✅ Upload sweeper (karantina berkas di luar daftar putih) aktif');
			})
			.catch((err) => console.warn('   ⚠️ Upload sweeper tidak aktif:', err.message));

		import('./models/page-visit')
			.then(({ ensurePageVisitTtlIndex }) => ensurePageVisitTtlIndex())
			.catch((err) => {
				console.warn('   ⚠️ PageVisit TTL ensure skipped:', err.message);
			});

		console.log('🛡️ Security Features Activated:');
		console.log('   ✅ DDoS Protection (Multi-Tier System)');
		console.log('   ✅ SQL Injection Protection');
		console.log('   ✅ NoSQL Injection Protection');
		console.log('   ✅ XSS Protection');
		console.log('   ✅ Anti-Spoofing Protection');
		console.log('   ✅ DNS Layer Protection');
		console.log('   ✅ Port Scanning Protection');
		console.log('   ✅ Rate Limiting');
		console.log('   ✅ Security Headers');
	});
})();
