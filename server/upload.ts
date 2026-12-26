import crypto from 'crypto';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { isProcessableImage, processImage } from './image-processor';
import { DEFAULT_IMAGE_URL, DEFAULT_MEMBER_IMAGE_PATH } from './constants/default-image';
import { registerUpload } from './services/file-scanner';
import { guardMulter } from './lib/upload-safety';

// Promisify fs functions
const mkdir = promisify(fs.mkdir);
const _writeFile = promisify(fs.writeFile);

/**
 * Wrapped writeFile that tracks the last written file for scan registration.
 * Not a replacement for registerUpload — just the raw fs write.
 */
const writeFile = _writeFile;

// Resolve project root from the script location rather than process.cwd(),
// so uploads land in the correct directory even if PM2/systemd starts
// the process from a different working directory.
const __upload_filename = fileURLToPath(import.meta.url);
const __upload_dirname = path.dirname(__upload_filename);
const PROJECT_ROOT = path.resolve(__upload_dirname, '..');

export const uploadDir = path.join(PROJECT_ROOT, 'uploads');
export const assetsDir = path.join(PROJECT_ROOT, 'attached_assets');
export { PROJECT_ROOT };

/** Thumbnail bawaan berita (file di `uploads/default-berita-image.png`) — jangan hapus dari disk saat ganti/hapus berita. */
export const DEFAULT_BERITA_IMAGE_PATH =
	'/uploads/default-berita-image.png';

/** Path lama (.jpg); tetap dianggap default agar tidak terhapus & migrasi DB bertahap aman. */
const LEGACY_DEFAULT_BERITA_IMAGE_JPG = '/uploads/default-berita-image.jpg';

export function isDefaultBeritaImageUrl(
	fileUrl: string | undefined | null,
): boolean {
	if (!fileUrl || typeof fileUrl !== 'string') return false;
	const t = fileUrl.trim();
	return (
		t === DEFAULT_BERITA_IMAGE_PATH || t === LEGACY_DEFAULT_BERITA_IMAGE_JPG
	);
}

export function isProtectedDefaultImageUrl(
	fileUrl: string | undefined | null,
): boolean {
	if (!fileUrl || typeof fileUrl !== 'string') return false;
	const t = fileUrl.trim();
	return (
		isDefaultBeritaImageUrl(t) ||
		t === DEFAULT_MEMBER_IMAGE_PATH ||
		t === DEFAULT_IMAGE_URL
	);
}

if (!fs.existsSync(uploadDir)) {
	fs.mkdirSync(uploadDir, { recursive: true });
}

if (!fs.existsSync(assetsDir)) {
	fs.mkdirSync(assetsDir, { recursive: true });
}

// Definisi kategori folder untuk organisasi yang lebih baik
export type UploadCategory =
	| 'organization' // Logo himpunan, foto ketua, divisi, dll
	| 'content' // Konten halaman (hero, about, vision-mission)
	| 'berita' // Gambar berita dan thumbnail
	| 'library' // Media library (foto/video kegiatan)
	| 'filosofi' // Gambar filosofi lambang HIMATIF (attached_assets/filosofi)
	| 'events' // Thumbnail dan attachment event
	| 'feedback' // Media saran/kritik
	| 'store' // Gambar produk toko
	| 'ilustrasi' // Gambar ilustrasi halaman publik
	| 'general'; // File umum lainnya

// Membuat subfolder jika belum ada
async function ensureUploadDirectory(
	category: UploadCategory,
	useAssetsDir: boolean,
): Promise<string> {
	const baseDir = useAssetsDir ? assetsDir : uploadDir;
	const categoryDir = path.join(baseDir, category);

	if (!fs.existsSync(categoryDir)) {
		await mkdir(categoryDir, { recursive: true });
	}

	return categoryDir;
}

/**
 * Sanitize a community slug for safe use as a filesystem directory name.
 */
function sanitizeSlug(slug: string): string {
	return slug
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9_-]/g, '_')
		.replace(/_{2,}/g, '_')
		.replace(/^_|_$/g, '') || 'unknown';
}

/**
 * Hapus seluruh folder unggahan komunitas tenant di `uploads/community/{slug}` dan
 * `attached_assets/community/{slug}`. Best-effort; dipanggil saat komunitas dihapus.
 */
export function removeCommunityUploadDirectories(tenantSlug: string): void {
	const safe = sanitizeSlug(tenantSlug);
	for (const base of [uploadDir, assetsDir]) {
		const dir = path.join(base, 'community', safe);
		try {
			if (fs.existsSync(dir)) {
				fs.rmSync(dir, { recursive: true, force: true });
			}
		} catch (e) {
			console.warn(`removeCommunityUploadDirectories(${safe}):`, e);
		}
	}
}

export interface TenantPathContext {
	isTenant: boolean;
	tenantSlug?: string;
}

/**
 * Resolve the physical directory and URL prefix for an upload,
 * scoped to a tenant when applicable.
 *
 * Non-tenant:  attached_assets/{sub}   or  uploads/{sub}
 * Tenant:      attached_assets/community/{slug}/{sub}  or  uploads/community/{slug}/{sub}
 */
export function resolveTenantPaths(
	sub: string,
	useAssetsDir: boolean,
	ctx: TenantPathContext,
): { dir: string; urlPrefix: string } {
	const baseDir = useAssetsDir ? assetsDir : uploadDir;
	const baseUrl = useAssetsDir ? '/attached_assets' : '/uploads';

	if (ctx.isTenant && ctx.tenantSlug) {
		const safe = sanitizeSlug(ctx.tenantSlug);
		const dir = path.join(baseDir, 'community', safe, sub);
		const urlPrefix = `${baseUrl}/community/${safe}/${sub}`;
		if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
		return { dir, urlPrefix };
	}

	const dir = path.join(baseDir, sub);
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	return { dir, urlPrefix: `${baseUrl}/${sub}` };
}

/**
 * Build a TenantPathContext from an Express request.
 */
export function tenantCtxFromReq(req: { isTenantRequest?: boolean; tenantSlug?: string }): TenantPathContext {
	return {
		isTenant: !!req.isTenantRequest,
		tenantSlug: req.tenantSlug,
	};
}

// Configure multer storage
const storage = multer.memoryStorage();

// Configure multer upload
const rawUploadMiddleware = multer({
	storage,
	limits: {
		fileSize: 100 * 1024 * 1024, // 100MB (sesuai dengan Nginx dan Express body parser limit)
	},
});

/**
 * Semua rute upload staf memakai ini. Sama seperti multer (single/array/fields/any/none), tetapi file
 * konten aktif (SVG, HTML, XML, skrip, executable) ditolak 400 sebelum handler rute berjalan.
 */
export const uploadMiddleware = {
	single: (name: string) => guardMulter(rawUploadMiddleware.single(name)),
	array: (name: string, maxCount?: number) => guardMulter(rawUploadMiddleware.array(name, maxCount)),
	fields: (fields: ReadonlyArray<multer.Field>) => guardMulter(rawUploadMiddleware.fields(fields)),
	any: () => guardMulter(rawUploadMiddleware.any()),
	none: () => rawUploadMiddleware.none(),
};

/** Nama berkas tetap sama saat gambar diganti, jadi alamatnya diberi penanda supaya cache tidak menampilkan yang lama. */
const withVersion = (url: string) => `${url}?v=${Date.now()}`;

/**
 * Handles file upload by writing to disk and returning URL
 */
export async function uploadHandler(
	file: Express.Multer.File,
	useAssetsDir: boolean = false,
	category: UploadCategory = 'general',
	oldFileUrl?: string,
	subFolder?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		if (oldFileUrl) {
			await deleteFile(oldFileUrl);
		}

		// Deteksi apakah file gambar (HEIC/HEIF/AVIF/JPEG/PNG/WebP/GIF/TIFF/BMP).
		// Kalau iya → proses ke WebP via pipeline sharp + heic-convert fallback
		// (lihat `processImage` di `image-processor.ts`). Output WebP konsisten
		// lintas kategori sehingga FE tidak perlu peduli format input user.
		const isImage = isProcessableImage(file.mimetype, file.originalname);

		const timestamp = Date.now();
		const randomName = crypto.randomBytes(8).toString('hex');
		const safeOriginalName = file.originalname
			.replace(/[^a-zA-Z0-9.]/g, '_')
			.substring(0, 20);
		// Untuk gambar → ekstensi `.webp` (output pipeline). Untuk non-gambar
		// (video, dokumen, dll.) → pertahankan ekstensi asli.
		const fileExtension = isImage ? '.webp' : path.extname(file.originalname);
		const fileName = `${timestamp}_${safeOriginalName}_${randomName}${fileExtension}`;

		const sub = subFolder ? `${category}/${subFolder}` : category;
		const { dir: categoryDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths(sub, useAssetsDir, tenant)
			: (() => {
				const d = path.join(useAssetsDir ? assetsDir : uploadDir, sub);
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: `${useAssetsDir ? '/attached_assets' : '/uploads'}/${sub}` };
			})();

		const filePath = path.join(categoryDir, fileName);

		let savedBytes = file.size;
		let savedMime = file.mimetype;
		if (isImage) {
			const processedBuffer = await processImage(file.buffer, {
				quality: 80,
				maxWidth: 1920,
				maxHeight: 1080,
				format: 'webp',
			});
			await writeFile(filePath, processedBuffer);
			savedBytes = processedBuffer.length;
			savedMime = 'image/webp';
		} else {
			await writeFile(filePath, file.buffer);
		}

		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl, diskPath: filePath, originalName: file.originalname,
			mimeType: savedMime, size: savedBytes, category,
			tenantSlug: tenant?.tenantSlug,
		});
		return fileUrl;
	} catch (error) {
		console.error('Error handling file upload:', error);
		throw new Error('File upload failed');
	}
}

/**
 * Handles berita image upload with automatic processing to WebP
 * Supports optional subFolder (e.g., beritaId) to organize content images
 */
export async function uploadBeritaImage(
	file: Express.Multer.File,
	oldFileUrl?: string,
	subFolder?: string,
	useAssetsDir: boolean = false,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		if (oldFileUrl && !isDefaultBeritaImageUrl(oldFileUrl)) {
			await deleteFile(oldFileUrl);
		}

		if (!isProcessableImage(file.mimetype, file.originalname)) {
			throw new Error(`File type ${file.mimetype} is not processable`);
		}

		const timestamp = Date.now();
		const randomName = crypto.randomBytes(8).toString('hex');
		const safeOriginalName = file.originalname
			.replace(/[^a-zA-Z0-9.]/g, '_')
			.substring(0, 20);
		const fileName = `${timestamp}_${safeOriginalName}_${randomName}.webp`;

		const sub = subFolder ? `berita/${subFolder}` : 'berita';
		const { dir: categoryDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths(sub, useAssetsDir, tenant)
			: (() => {
				const d = path.join(useAssetsDir ? assetsDir : uploadDir, sub);
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: `${useAssetsDir ? '/attached_assets' : '/uploads'}/${sub}` };
			})();

		const filePath = path.join(categoryDir, fileName);

		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});

		await writeFile(filePath, processedBuffer);

		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl, diskPath: filePath, originalName: file.originalname,
			mimeType: 'image/webp', size: processedBuffer.length, category: 'berita',
			tenantSlug: tenant?.tenantSlug,
		});
		return fileUrl;
	} catch (error) {
		console.error('Error processing berita image:', error);
		throw new Error('Failed to process berita image');
	}
}

/** Gambar thumbnail/galeri produk toko → uploads/store/ (WebP) */
export async function uploadStoreProductImage(
	file: Express.Multer.File,
	oldFileUrl?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		await maybeDeleteLocalUpload(oldFileUrl);

		if (!isProcessableImage(file.mimetype, file.originalname)) {
			throw new Error(`File type ${file.mimetype} is not processable`);
		}

		const timestamp = Date.now();
		const randomName = crypto.randomBytes(8).toString('hex');
		const safeOriginalName = file.originalname
			.replace(/[^a-zA-Z0-9.]/g, '_')
			.substring(0, 20);
		const fileName = `${timestamp}_${safeOriginalName}_${randomName}.webp`;

		const sub = 'store';
		const { dir: categoryDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths(sub, false, tenant)
			: (() => {
					const d = path.join(uploadDir, sub);
					if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
					return { dir: d, urlPrefix: `/uploads/${sub}` };
				})();

		const filePath = path.join(categoryDir, fileName);

		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});

		await writeFile(filePath, processedBuffer);

		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processedBuffer.length,
			category: 'store',
			tenantSlug: tenant?.tenantSlug,
		});
		return fileUrl;
	} catch (error) {
		console.error('Error processing store product image:', error);
		throw new Error('Failed to process store product image');
	}
}

/** Multer khusus media ulasan: maks 5 file, 30 MB per file (batas per jenis dicek lagi di route). */
export const reviewMediaMiddleware = multer({
	storage,
	limits: { fileSize: 30 * 1024 * 1024, files: 5, fields: 12 },
});

/** Batas media ulasan (dipakai route dan UI): 4 foto + 1 video, video maks 30 MB. */
export const REVIEW_MEDIA_LIMITS = { maxImages: 4, maxVideos: 1, maxImageBytes: 8 * 1024 * 1024, maxVideoBytes: 30 * 1024 * 1024 } as const;

const REVIEW_VIDEO_TYPES: Record<string, string> = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };

/** Cek tanda tangan file (magic bytes) video: mp4/mov punya 'ftyp' di byte 4-8, webm diawali EBML. */
function looksLikeVideo(buf: Buffer, mime: string): boolean {
	if (buf.length < 16) return false;
	if (mime === 'video/webm') return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
	return buf.subarray(4, 8).toString('ascii') === 'ftyp';
}

export function classifyReviewMedia(file: Express.Multer.File): 'image' | 'video' | null {
	if (REVIEW_VIDEO_TYPES[file.mimetype]) return 'video';
	if (isProcessableImage(file.mimetype, file.originalname)) return 'image';
	return null;
}

/**
 * Simpan satu media ulasan. Foto diproses ulang ke WebP (membuang metadata/payload tersembunyi);
 * video divalidasi tipe + tanda tangan file lalu disimpan apa adanya. Keduanya didaftarkan ke pemindai
 * antivirus (ClamAV) seperti upload lain.
 */
export async function uploadStoreReviewMedia(
	file: Express.Multer.File,
	tenant?: TenantPathContext,
): Promise<{ url: string; type: 'image' | 'video'; size: number }> {
	const kind = classifyReviewMedia(file);
	if (!kind) throw new Error('Tipe file tidak didukung');
	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const sub = 'store/reviews';
	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths(sub, false, tenant)
		: (() => {
				const d = path.join(uploadDir, sub);
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: `/uploads/${sub}` };
			})();

	let buffer: Buffer;
	let ext: string;
	let mime: string;
	if (kind === 'image') {
		buffer = await processImage(file.buffer, { quality: 78, maxWidth: 1600, maxHeight: 1600, format: 'webp' });
		ext = '.webp';
		mime = 'image/webp';
	} else {
		if (!looksLikeVideo(file.buffer, file.mimetype)) throw new Error('Isi file bukan video yang valid');
		buffer = file.buffer;
		ext = REVIEW_VIDEO_TYPES[file.mimetype];
		mime = file.mimetype;
	}
	const fileName = `${timestamp}_${randomName}${ext}`;
	const filePath = path.join(categoryDir, fileName);
	await writeFile(filePath, buffer);
	const url = `${urlPrefix}/${fileName}`;
	registerUploadedFile({ url, diskPath: filePath, originalName: file.originalname, mimeType: mime, size: buffer.length, category: 'store-review', tenantSlug: tenant?.tenantSlug });
	return { url, type: kind, size: buffer.length };
}

/** Multer khusus media Karya Mahasiswa: 1 file per request, maks 30 MB (batas per jenis dicek lagi di route). */
export const karyaMediaMiddleware = multer({
	storage,
	limits: { fileSize: 30 * 1024 * 1024, files: 1, fields: 8 },
});

/**
 * Simpan media Karya Mahasiswa ke uploads/karya/<studentId>/. Foto diproses ulang ke WebP (metadata/payload
 * tersembunyi dibuang); video divalidasi tipe + tanda tangan file. Didaftarkan ke pemindai antivirus.
 * `avatar: true` → foto persegi kecil 400px.
 */
export async function uploadKaryaMedia(
	file: Express.Multer.File,
	studentId: string,
	opts: { avatar?: boolean } = {},
): Promise<{ url: string; type: 'image' | 'video'; size: number }> {
	if (!/^[a-f0-9]{24}$/.test(studentId)) throw new Error('ID tidak valid');
	const kind = classifyReviewMedia(file);
	if (!kind) throw new Error('Tipe file tidak didukung');
	if (opts.avatar && kind !== 'image') throw new Error('Foto profil harus gambar');
	const sub = `karya/${studentId}`;
	const dir = path.join(uploadDir, sub);
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
	let buffer: Buffer;
	let ext: string;
	let mime: string;
	if (kind === 'image') {
		buffer = opts.avatar
			? await processImage(file.buffer, { quality: 80, maxWidth: 400, maxHeight: 400, format: 'webp' })
			: await processImage(file.buffer, { quality: 80, maxWidth: 1920, maxHeight: 1920, format: 'webp' });
		ext = '.webp';
		mime = 'image/webp';
	} else {
		if (!looksLikeVideo(file.buffer, file.mimetype)) throw new Error('Isi file bukan video yang valid');
		buffer = file.buffer;
		ext = REVIEW_VIDEO_TYPES[file.mimetype];
		mime = file.mimetype;
	}
	const fileName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
	const filePath = path.join(dir, fileName);
	await writeFile(filePath, buffer);
	const url = `/uploads/${sub}/${fileName}`;
	registerUploadedFile({ url, diskPath: filePath, originalName: file.originalname, mimeType: mime, size: buffer.length, category: 'karya' });
	return { url, type: kind, size: buffer.length };
}

/** Hapus file media karya milik mahasiswa tertentu (hanya di folder miliknya). */
export async function deleteKaryaMediaFile(url: string, studentId: string): Promise<void> {
	const prefix = `/uploads/karya/${studentId}/`;
	if (!url.startsWith(prefix) || url.includes('..')) return;
	const name = url.slice(prefix.length);
	if (!/^[\w.-]+$/.test(name)) return;
	try {
		await fs.promises.unlink(path.join(uploadDir, 'karya', studentId, name));
	} catch {
		/* sudah tidak ada */
	}
}

/**
 * Upload a content image for an event's rich-text description.
 * Files go under events/{eventId}/content/ (or events/{parentId}/sub-events/{eventId}/content/).
 */
export async function uploadEventContentImage(
	file: Express.Multer.File,
	eventId: string,
	parentEventId?: string | null,
	tenant?: TenantPathContext,
): Promise<string> {
	if (!isProcessableImage(file.mimetype, file.originalname)) {
		throw new Error(`File type ${file.mimetype} is not processable`);
	}

	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const safeOriginalName = file.originalname
		.replace(/[^a-zA-Z0-9.]/g, '_')
		.substring(0, 20);
	const fileName = `${timestamp}_${safeOriginalName}_${randomName}.webp`;

	const sub = parentEventId
		? `events/${parentEventId}/sub-events/${eventId}/content`
		: `events/${eventId}/content`;

	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths(sub, false, tenant)
		: (() => {
			const d = path.join(uploadDir, sub);
			if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
			return { dir: d, urlPrefix: `/uploads/${sub}` };
		})();

	const filePath = path.join(categoryDir, fileName);

	const processedBuffer = await processImage(file.buffer, {
		quality: 80,
		maxWidth: 1920,
		maxHeight: 1080,
		format: 'webp',
	});

	await writeFile(filePath, processedBuffer);
	const fileUrl = `${urlPrefix}/${fileName}`;
	registerUploadedFile({
		url: fileUrl,
		diskPath: filePath,
		originalName: file.originalname,
		mimeType: 'image/webp',
		size: processedBuffer.length,
		category: 'events-content',
		tenantSlug: tenant?.tenantSlug,
	});
	return fileUrl;
}

/**
 * Upload a thumbnail specifically for an event, stored under events/{eventId}/thumbnail/.
 */
export async function uploadEventThumbnail(
	file: Express.Multer.File,
	eventId: string,
	parentEventId?: string | null,
	oldFileUrl?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	if (oldFileUrl) await deleteFile(oldFileUrl);

	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const ext = path.extname(file.originalname) || '.webp';
	const safeOriginalName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '_').substring(0, 20);
	const fileName = `${timestamp}_${safeOriginalName}_${randomName}${ext}`;

	const sub = parentEventId
		? `events/${parentEventId}/sub-events/${eventId}/thumbnail`
		: `events/${eventId}/thumbnail`;

	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths(sub, false, tenant)
		: (() => {
			const d = path.join(uploadDir, sub);
			if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
			return { dir: d, urlPrefix: `/uploads/${sub}` };
		})();

	const filePath = path.join(categoryDir, fileName);

	if (isProcessableImage(file.mimetype, file.originalname)) {
		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});
		await writeFile(filePath, processedBuffer);
		registerUploadedFile({
			url: `${urlPrefix}/${fileName}`,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processedBuffer.length,
			category: 'events-thumbnail',
			tenantSlug: tenant?.tenantSlug,
		});
	} else {
		await writeFile(filePath, file.buffer);
		registerUploadedFile({
			url: `${urlPrefix}/${fileName}`,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: file.mimetype,
			size: file.size,
			category: 'events-thumbnail',
			tenantSlug: tenant?.tenantSlug,
		});
	}

	return `${urlPrefix}/${fileName}`;
}

/**
 * Upload an attachment for an event, stored under events/{eventId}/attachments/.
 */
export async function uploadEventAttachment(
	file: Express.Multer.File,
	eventId: string,
	parentEventId?: string | null,
	tenant?: TenantPathContext,
): Promise<string> {
	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const ext = path.extname(file.originalname);
	const safeOriginalName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '_').substring(0, 20);
	const fileName = `${timestamp}_${safeOriginalName}_${randomName}${ext}`;

	const sub = parentEventId
		? `events/${parentEventId}/sub-events/${eventId}/attachments`
		: `events/${eventId}/attachments`;

	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths(sub, false, tenant)
		: (() => {
			const d = path.join(uploadDir, sub);
			if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
			return { dir: d, urlPrefix: `/uploads/${sub}` };
		})();

	const filePath = path.join(categoryDir, fileName);
	await writeFile(filePath, file.buffer);
	const fileUrl = `${urlPrefix}/${fileName}`;
	registerUploadedFile({
		url: fileUrl,
		diskPath: filePath,
		originalName: file.originalname,
		mimeType: file.mimetype,
		size: file.size,
		category: 'events-attachment',
		tenantSlug: tenant?.tenantSlug,
	});
	return fileUrl;
}

/**
 * Cleanup unused event content images from disk.
 * Works for both main and tenant by resolving correct path.
 */
export async function cleanupEventImages(
	eventId: string,
	usedImageUrls: string[],
	parentEventId?: string | null,
	tenant?: TenantPathContext,
): Promise<void> {
	const sub = parentEventId
		? `events/${parentEventId}/sub-events/${eventId}/content`
		: `events/${eventId}/content`;

	const { dir, urlPrefix } =
		tenant?.isTenant && tenant.tenantSlug
			? resolveTenantPaths(sub, false, tenant)
			: { dir: path.join(uploadDir, sub), urlPrefix: `/uploads/${sub}` };

	try {
		if (!fs.existsSync(dir)) return;
		const files = fs.readdirSync(dir);

		if (usedImageUrls.length === 0) {
			for (const file of files) {
				await promisify(fs.unlink)(path.join(dir, file)).catch(() => {});
			}
		} else {
			const pathMarker = `${urlPrefix}/`;
			const usedFilenames = usedImageUrls
				.filter((url) => url.includes(pathMarker))
				.map((url) => url.split(pathMarker).pop()!)
				.filter(Boolean);
			for (const file of files) {
				if (!usedFilenames.includes(file)) {
					await promisify(fs.unlink)(path.join(dir, file)).catch(() => {});
				}
			}
		}
	} catch (e) {
		console.warn(`cleanupEventImages(${eventId}):`, e);
	}
}

/**
 * Delete the entire file directory tree for an event (thumbnail, content, attachments).
 * Used on cascade delete of event/sub-event.
 */
export async function deleteEventFileTree(
	eventId: string,
	parentEventId?: string | null,
	tenant?: TenantPathContext,
): Promise<void> {
	const sub = parentEventId
		? `events/${parentEventId}/sub-events/${eventId}`
		: `events/${eventId}`;

	const resolveDir = (t?: TenantPathContext) => {
		if (t?.isTenant && t.tenantSlug) {
			const safe = t.tenantSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/_{2,}/g, '_').replace(/^_|_$/g, '') || 'unknown';
			return path.join(uploadDir, 'community', safe, sub);
		}
		return path.join(uploadDir, sub);
	};

	const dir = resolveDir(tenant);
	try {
		if (fs.existsSync(dir)) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	} catch (e) {
		console.warn(`deleteEventFileTree(${eventId}):`, e);
	}
}

/**
 * Handles organization member image upload with automatic processing
 * Converts PNG/JPEG to WebP with compression while maintaining resolution
 */
export async function uploadOrganizationMemberImage(
	file: Express.Multer.File,
	oldFileUrl?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		if (oldFileUrl) {
			await deleteFile(oldFileUrl);
		}

		const timestamp = Date.now();
		const randomName = crypto.randomBytes(8).toString('hex');
		const safeOriginalName = file.originalname
			.replace(/[^a-zA-Z0-9.]/g, '_')
			.substring(0, 20);
		const fileName = `${timestamp}_${safeOriginalName}_${randomName}.webp`;

		if (!isProcessableImage(file.mimetype, file.originalname)) {
			throw new Error(`File type ${file.mimetype} is not processable`);
		}

		const { dir: categoryDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths('organization', false, tenant)
			: (() => {
				const d = path.join(uploadDir, 'organization');
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: '/uploads/organization' };
			})();

		const filePath = path.join(categoryDir, fileName);

		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});

		await writeFile(filePath, processedBuffer);
		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processedBuffer.length,
			category: 'organization',
			tenantSlug: tenant?.tenantSlug,
		});
		return fileUrl;
	} catch (error) {
		console.error('Error processing organization member image:', error);
		throw new Error('Failed to process organization member image');
	}
}

const LOCAL_UPLOADS_PREFIX = '/uploads/';

function registerUploadedFile(opts: {
	url: string;
	diskPath: string;
	originalName: string;
	mimeType: string;
	size: number;
	category: string;
	tenantSlug?: string;
}): void {
	registerUpload(opts).catch((err) => {
		console.error('[upload:registerUpload] Failed to register uploaded file', {
			url: opts.url,
			category: opts.category,
			tenantSlug: opts.tenantSlug || 'main',
			error: err instanceof Error ? err.message : String(err),
		});
	});
}

function maybeDeleteLocalUpload(oldFileUrl?: string): Promise<void> {
	if (!oldFileUrl || !oldFileUrl.startsWith(LOCAL_UPLOADS_PREFIX)) {
		return Promise.resolve();
	}
	return deleteFile(oldFileUrl);
}

/**
 * Foto anggota Prodi (dosen / staff / pimpinan): WebP ke uploads/prodi/lecturers/{slug}.webp
 */
export async function uploadProdiLecturerPhoto(
	file: Express.Multer.File,
	slug: string,
	oldFileUrl?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		await maybeDeleteLocalUpload(oldFileUrl);

		if (!isProcessableImage(file.mimetype, file.originalname)) {
			throw new Error(`File type ${file.mimetype} is not processable`);
		}

		const safeSlug = String(slug)
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9-]+/g, '-')
			.replace(/^-+|-+$/g, '');
		if (!safeSlug) {
			throw new Error('Invalid slug');
		}

		const { dir: lecturersDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths('prodi/lecturers', false, tenant)
			: (() => {
				const d = path.join(uploadDir, 'prodi', 'lecturers');
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: '/uploads/prodi/lecturers' };
			})();

		const fileName = `${safeSlug}.webp`;
		const filePath = path.join(lecturersDir, fileName);

		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});

		await writeFile(filePath, processedBuffer);
		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processedBuffer.length,
			category: 'prodi-lecturers',
			tenantSlug: tenant?.tenantSlug,
		});
		return withVersion(fileUrl);
	} catch (error) {
		console.error('Error processing prodi lecturer photo:', error);
		throw new Error('Failed to process prodi photo');
	}
}

export type ProdiLabType = 'teaching' | 'research';

/**
 * Gambar laboratorium Prodi: uploads/prodi/labs/{type}/{labIndex}-{imgIndex}.webp
 * (sama dengan pola cache di prodi-sync)
 */
export async function uploadProdiLabPhoto(
	file: Express.Multer.File,
	type: ProdiLabType,
	labIndex: number,
	imgIndex: number,
	oldFileUrl?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		if (type !== 'teaching' && type !== 'research') {
			throw new Error('Invalid lab type');
		}
		if (!Number.isInteger(labIndex) || labIndex < 0) {
			throw new Error('Invalid lab index');
		}
		if (!Number.isInteger(imgIndex) || imgIndex < 0) {
			throw new Error('Invalid image index');
		}

		await maybeDeleteLocalUpload(oldFileUrl);

		if (!isProcessableImage(file.mimetype, file.originalname)) {
			throw new Error(`File type ${file.mimetype} is not processable`);
		}

		const { dir: labsDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths(`prodi/labs/${type}`, false, tenant)
			: (() => {
				const d = path.join(uploadDir, 'prodi', 'labs', type);
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: `/uploads/prodi/labs/${type}` };
			})();

		const fileName = `${labIndex}-${imgIndex}.webp`;
		const filePath = path.join(labsDir, fileName);

		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});

		await writeFile(filePath, processedBuffer);
		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processedBuffer.length,
			category: `prodi-labs-${type}`,
			tenantSlug: tenant?.tenantSlug,
		});
		return withVersion(fileUrl);
	} catch (error) {
		console.error('Error processing prodi lab photo:', error);
		throw new Error('Failed to process prodi lab photo');
	}
}

/**
 * Gambar struktur organisasi Prodi: uploads/prodi/organization-structure.webp
 */
export async function uploadProdiOrganizationStructureImage(
	file: Express.Multer.File,
	oldFileUrl?: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		await maybeDeleteLocalUpload(oldFileUrl);

		if (!isProcessableImage(file.mimetype, file.originalname)) {
			throw new Error(`File type ${file.mimetype} is not processable`);
		}

		const { dir: prodiDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths('prodi', false, tenant)
			: (() => {
				const d = path.join(uploadDir, 'prodi');
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: '/uploads/prodi' };
			})();

		const fileName = 'organization-structure.webp';
		const filePath = path.join(prodiDir, fileName);

		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 2400,
			maxHeight: 2400,
			format: 'webp',
		});

		await writeFile(filePath, processedBuffer);
		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processedBuffer.length,
			category: 'prodi-organization-structure',
			tenantSlug: tenant?.tenantSlug,
		});
		return withVersion(fileUrl);
	} catch (error) {
		console.error('Error processing prodi organization structure image:', error);
		throw new Error('Failed to process prodi organization structure image');
	}
}

/**
 * Upload gambar filosofi ke attached_assets/filosofi/{key}-{waktu}.webp, selalu dikonversi ke WebP
 */
export async function uploadFilosofiImage(
	file: Express.Multer.File,
	key: string,
	tenant?: TenantPathContext,
): Promise<string> {
	try {
		const { dir: filosofiDir, urlPrefix } = tenant?.isTenant
			? resolveTenantPaths('filosofi', true, tenant)
			: (() => {
				const d = path.join(assetsDir, 'filosofi');
				if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
				return { dir: d, urlPrefix: '/attached_assets/filosofi' };
			})();

		const safeKey = key.replace(/[/\\?*:<>|]/g, '_').trim();
		if (!safeKey) {
			throw new Error('Key is required for filosofi upload');
		}
		// Nama selalu baru supaya gambar lama tidak tersangkut di cache, dan gambar bawaan {key}.png tetap ada
		const fileName = `${safeKey}-${Date.now()}.webp`;
		const processed = await processImage(file.buffer, { quality: 85, maxWidth: 1600, maxHeight: 1600, format: 'webp' });
		const filePath = path.join(filosofiDir, fileName);
		await writeFile(filePath, processed);

		// Dua gambar sebelumnya tetap disimpan, karena unggahan baru belum tentu jadi disimpan
		const older = fs
			.readdirSync(filosofiDir)
			.filter((f) => f.startsWith(`${safeKey}-`) && /^\d+\.webp$/.test(f.slice(safeKey.length + 1)))
			.sort()
			.reverse()
			.slice(3);
		for (const f of older) {
			try { fs.unlinkSync(path.join(filosofiDir, f)); } catch {}
		}
		const fileUrl = `${urlPrefix}/${fileName}`;
		registerUploadedFile({
			url: fileUrl,
			diskPath: filePath,
			originalName: file.originalname,
			mimeType: 'image/webp',
			size: processed.length,
			category: 'filosofi',
			tenantSlug: tenant?.tenantSlug,
		});
		return fileUrl;
	} catch (error) {
		console.error('Error uploading filosofi image:', error);
		throw new Error('Filosofi image upload failed');
	}
}

/**
 * Upload feedback image: konversi ke WebP, simpan di uploads/feedback/
 */
export async function uploadFeedbackImage(
	file: Express.Multer.File,
	tenant?: TenantPathContext,
): Promise<{ url: string; originalName: string }> {
	if (!isProcessableImage(file.mimetype, file.originalname)) {
		throw new Error(`File type ${file.mimetype} is not a processable image`);
	}

	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const fileName = `${timestamp}_${randomName}.webp`;

	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths('feedback', false, tenant)
		: (() => {
			const d = path.join(uploadDir, 'feedback');
			if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
			return { dir: d, urlPrefix: '/uploads/feedback' };
		})();

	const filePath = path.join(categoryDir, fileName);

	const processedBuffer = await processImage(file.buffer, {
		quality: 80,
		maxWidth: 1920,
		maxHeight: 1080,
		format: 'webp',
	});

	await writeFile(filePath, processedBuffer);

	const feedbackResult = {
		url: `${urlPrefix}/${fileName}`,
		originalName: file.originalname,
	};
	registerUploadedFile({
		url: feedbackResult.url, diskPath: filePath, originalName: file.originalname,
		mimeType: 'image/webp', size: processedBuffer.length, category: 'feedback',
		tenantSlug: tenant?.tenantSlug,
	});
	return feedbackResult;
}

/**
 * Upload any file type (universal) — saves as-is without conversion.
 * Images are still processed to WebP for consistency; other types kept raw.
 */
export async function uploadUniversalFile(
	file: Express.Multer.File,
	subCategory: string = 'feedback',
	tenant?: TenantPathContext,
): Promise<{ url: string; originalName: string; mimeType: string; size: number }> {
	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const safeOriginalName = file.originalname
		.replace(/[^a-zA-Z0-9.]/g, '_')
		.substring(0, 40);

	const shouldProcessAsImage = isProcessableImage(file.mimetype, file.originalname);

	const fileExtension = shouldProcessAsImage
		? '.webp'
		: (path.extname(file.originalname) || '.bin');
	const fileName = `${timestamp}_${safeOriginalName}_${randomName}${fileExtension}`;

	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths(subCategory, false, tenant)
		: (() => {
			const d = path.join(uploadDir, subCategory);
			if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
			return { dir: d, urlPrefix: `/uploads/${subCategory}` };
		})();

	const filePath = path.join(categoryDir, fileName);
	let savedSize = file.size;

	if (shouldProcessAsImage) {
		const processedBuffer = await processImage(file.buffer, {
			quality: 80,
			maxWidth: 1920,
			maxHeight: 1080,
			format: 'webp',
		});
		await writeFile(filePath, processedBuffer);
		savedSize = processedBuffer.length;
	} else {
		await writeFile(filePath, file.buffer);
		savedSize = file.size;
	}

	const result = {
		url: `${urlPrefix}/${fileName}`,
		originalName: file.originalname,
		mimeType: shouldProcessAsImage ? 'image/webp' : file.mimetype,
		size: savedSize,
	};

	registerUploadedFile({
		url: result.url, diskPath: filePath, originalName: file.originalname,
		mimeType: result.mimeType, size: result.size, category: subCategory,
		tenantSlug: tenant?.tenantSlug,
	});

	return result;
}

/**
 * Delete file from uploads directory
 */
export async function deleteFile(fileUrl: string): Promise<void> {
	try {
		if (!fileUrl || fileUrl === '') return;
		if (isProtectedDefaultImageUrl(fileUrl)) return;

		// Tolak path traversal: URL lama bisa datang dari body request (oldFileUrl)
		if (/(^|[\\/])\.\.([\\/]|$)/.test(fileUrl) || fileUrl.includes('\u0000')) {
			console.warn('deleteFile ditolak (path tidak valid):', fileUrl.slice(0, 120));
			return;
		}

		// Extract filename and category from URL
		const urlParts = fileUrl.split(/[?#]/)[0].split('/');
		const fileName = urlParts[urlParts.length - 1];
		let category = 'general';
		let baseDir = uploadDir;

		// Determine category and base directory from URL structure
		if (fileUrl.includes('/attached_assets/')) {
			baseDir = assetsDir;
			const assetIndex = urlParts.indexOf('attached_assets');
			if (assetIndex !== -1 && urlParts[assetIndex + 1]) {
				category = urlParts[assetIndex + 1];
			}
		} else if (fileUrl.includes('/uploads/')) {
			baseDir = uploadDir;
			const uploadIndex = urlParts.indexOf('uploads');
			if (uploadIndex !== -1) {
				const relParts = urlParts.slice(uploadIndex + 1).filter(Boolean);
				if (relParts.length > 0) {
					category = relParts[0];
					const nestedPath = path.join(baseDir, ...relParts);
					if (fs.existsSync(nestedPath)) {
						await promisify(fs.unlink)(nestedPath);
						console.log(`Deleted old file: ${nestedPath}`);
						return;
					}
				}
			}
		}

		// Construct file path (satu segmen kategori + nama file; kompatibilitas URL lama)
		const filePath = path.join(baseDir, category, fileName);

		// Check if file exists and delete
		if (fs.existsSync(filePath)) {
			await promisify(fs.unlink)(filePath);
			console.log(`Deleted old file: ${filePath}`);
		} else {
			// Fallback: try direct path without category (for old files)
			const fallbackPath = path.join(baseDir, fileName);
			if (fs.existsSync(fallbackPath)) {
				await promisify(fs.unlink)(fallbackPath);
				console.log(`Deleted old file (fallback): ${fallbackPath}`);
			}
		}
	} catch (error) {
		console.error('Error deleting file:', error);
		// Don't throw error here - file deletion shouldn't break upload process
	}
}

/**
 * Upload an attachment for a berita article, stored under berita/{beritaId}/attachments/.
 * Files are saved as-is so any MIME type (PDF, ZIP, video, image) is preserved.
 */
export async function uploadBeritaAttachment(
	file: Express.Multer.File,
	beritaId: string,
	tenant?: TenantPathContext,
): Promise<string> {
	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const ext = path.extname(file.originalname);
	const safeOriginalName = file.originalname
		.replace(/[^a-zA-Z0-9.]/g, '_')
		.substring(0, 20);
	const fileName = `${timestamp}_${safeOriginalName}_${randomName}${ext}`;

	const sub = `berita/${beritaId}/attachments`;
	const { dir: categoryDir, urlPrefix } = tenant?.isTenant
		? resolveTenantPaths(sub, false, tenant)
		: (() => {
			const d = path.join(uploadDir, sub);
			if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
			return { dir: d, urlPrefix: `/uploads/${sub}` };
		})();

	const filePath = path.join(categoryDir, fileName);
	await writeFile(filePath, file.buffer);
	const fileUrl = `${urlPrefix}/${fileName}`;
	registerUploadedFile({
		url: fileUrl,
		diskPath: filePath,
		originalName: file.originalname,
		mimeType: file.mimetype,
		size: file.size,
		category: 'berita-attachment',
		tenantSlug: tenant?.tenantSlug,
	});
	return fileUrl;
}

/**
 * Cleanup unused attachment files from berita/{beritaId}/attachments folder.
 * Compares disk files vs incoming "still used" attachment URLs.
 */
export async function cleanupBeritaAttachments(
	beritaId: string,
	usedAttachmentUrls: string[],
	tenant?: TenantPathContext,
): Promise<void> {
	const sub = `berita/${beritaId}/attachments`;
	const { dir, urlPrefix } =
		tenant?.isTenant && tenant.tenantSlug
			? resolveTenantPaths(sub, false, tenant)
			: {
				dir: path.join(uploadDir, sub),
				urlPrefix: `/uploads/${sub}`,
			};

	try {
		if (!fs.existsSync(dir)) return;
		const files = fs.readdirSync(dir);

		if (usedAttachmentUrls.length === 0) {
			for (const file of files) {
				await promisify(fs.unlink)(path.join(dir, file)).catch(() => {});
			}
		} else {
			const pathMarker = `${urlPrefix}/`;
			const usedFilenames = usedAttachmentUrls
				.filter((url) => url.includes(pathMarker))
				.map((url) => path.basename(url));
			for (const file of files) {
				if (!usedFilenames.includes(file)) {
					await promisify(fs.unlink)(path.join(dir, file)).catch(() => {});
				}
			}
		}

		const remaining = fs.readdirSync(dir);
		if (remaining.length === 0) {
			fs.rmdirSync(dir);
		}
	} catch (e) {
		console.warn(`cleanupBeritaAttachments(${beritaId}):`, e);
	}
}

/**
 * Hapus seluruh folder file berita (`uploads/berita/{beritaId}` atau path tenant)
 * termasuk gambar konten, thumbnail (jika ada di folder), dan attachments.
 * Dipanggil ketika berita dihapus permanen.
 */
export async function deleteBeritaFileTree(
	beritaId: string,
	tenant?: TenantPathContext,
): Promise<void> {
	const sub = `berita/${beritaId}`;
	const resolveDir = (t?: TenantPathContext) => {
		if (t?.isTenant && t.tenantSlug) {
			const safe = sanitizeSlug(t.tenantSlug);
			return path.join(uploadDir, 'community', safe, sub);
		}
		return path.join(uploadDir, sub);
	};

	const dir = resolveDir(tenant);
	try {
		if (fs.existsSync(dir)) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	} catch (e) {
		console.warn(`deleteBeritaFileTree(${beritaId}):`, e);
	}
}

/**
 * Cleanup unused images from berita folder (main DB or tenant community path).
 */
export async function cleanupBeritaImages(
	beritaId: string,
	usedImageUrls: string[],
	tenant?: TenantPathContext,
): Promise<void> {
	const { dir, urlPrefix } =
		tenant?.isTenant && tenant.tenantSlug
			? resolveTenantPaths(`berita/${beritaId}`, false, tenant)
			: {
				dir: path.join(uploadDir, 'berita', beritaId),
				urlPrefix: `/uploads/berita/${beritaId}`,
			};
	const dirs = [dir];

	for (const cleanupDir of dirs) {
		try {
			if (!fs.existsSync(cleanupDir)) continue;

			// Hanya file; subfolder (mis. attachments/) dikelola terpisah — unlink folder = EISDIR.
			const files = fs
				.readdirSync(cleanupDir, { withFileTypes: true })
				.filter((d) => d.isFile())
				.map((d) => d.name);
			console.log(`📂 Found ${files.length} files in ${cleanupDir}`);

			if (usedImageUrls.length === 0) {
				for (const file of files) {
					const filePath = path.join(cleanupDir, file);
					await promisify(fs.unlink)(filePath);
					console.log(`Deleted: ${filePath}`);
				}
			} else {
				const pathMarker = `${urlPrefix}/`;
				const usedFilenames = usedImageUrls
					.filter((url) => url.includes(pathMarker))
					.map((url) => path.basename(url));

				for (const file of files) {
					if (!usedFilenames.includes(file)) {
						const filePath = path.join(cleanupDir, file);
						await promisify(fs.unlink)(filePath);
						console.log(`🧹 Cleaned up unused image: ${filePath}`);
					}
				}
			}

			const remainingFiles = fs.readdirSync(cleanupDir);
			if (remainingFiles.length === 0) {
				fs.rmdirSync(cleanupDir);
				console.log(`📁 Removed empty directory: ${cleanupDir}`);
			}
		} catch (error) {
			console.error(`Error cleaning up images in ${cleanupDir}:`, error);
		}
	}
}

/**
 * Extract image URLs from berita content
 */
export function extractImageUrlsFromContent(content: string): string[] {
	const imgRegex = /<img[^>]+src="([^"]+)"[^>]*>/g;
	const urls: string[] = [];
	let match;

	while ((match = imgRegex.exec(content)) !== null) {
		urls.push(match[1]);
	}

	return urls;
}

/**
 * Helper function to migrate existing files to organized folders
 */
export async function migrateExistingFiles(): Promise<void> {
	try {
		console.log('Starting file migration...');

		// Migrate files from attached_assets root to subfolders
		const assetFiles = fs
			.readdirSync(assetsDir)
			.filter((file) => fs.statSync(path.join(assetsDir, file)).isFile());

		for (const file of assetFiles) {
			const oldPath = path.join(assetsDir, file);
			const newPath = path.join(assetsDir, 'general', file);

			// Ensure general folder exists
			await ensureUploadDirectory('general', true);

			// Move file
			fs.renameSync(oldPath, newPath);
			console.log(`Migrated: ${file} -> general/${file}`);
		}

		// Migrate files from uploads root to subfolders
		if (fs.existsSync(uploadDir)) {
			const uploadFiles = fs
				.readdirSync(uploadDir)
				.filter((file) => fs.statSync(path.join(uploadDir, file)).isFile());

			for (const file of uploadFiles) {
				const oldPath = path.join(uploadDir, file);
				const newPath = path.join(uploadDir, 'general', file);

				// Ensure general folder exists
				await ensureUploadDirectory('general', false);

				// Move file
				fs.renameSync(oldPath, newPath);
				console.log(`Migrated: ${file} -> general/${file}`);
			}
		}

		console.log('File migration completed!');
	} catch (error) {
		console.error('Error during file migration:', error);
	}
}

// ---------------------------------------------------------------------------
// Temporary onboarding upload helpers
// ---------------------------------------------------------------------------

const TEMP_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Upload a file to a temporary namespace scoped by registration code.
 * Returns { url, diskPath } so the caller can store metadata.
 */
export async function uploadTempOnboarding(
	file: Express.Multer.File,
	code: string,
	category: UploadCategory = 'organization',
): Promise<{ url: string; diskPath: string }> {
	const safeCode = code.replace(/[^a-zA-Z0-9_-]/g, '_');
	// category datang dari body publik: hanya huruf/angka/_/- agar tidak bisa keluar folder (path traversal)
	const safeCategory = String(category).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'organization';
	const sub = `community/tmp/${safeCode}/${safeCategory}`;
	const dir = path.join(assetsDir, sub);
	if (!path.resolve(dir).startsWith(path.resolve(assetsDir) + path.sep)) throw new Error('Path tidak valid');
	if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

	const timestamp = Date.now();
	const randomName = crypto.randomBytes(8).toString('hex');
	const ext = path.extname(file.originalname) || '.bin';
	const safeName = file.originalname.replace(/[^a-zA-Z0-9.]/g, '_').substring(0, 20);
	const fileName = `${timestamp}_${safeName}_${randomName}${ext}`;
	const filePath = path.join(dir, fileName);
	await writeFile(filePath, file.buffer);

	const url = `/attached_assets/${sub}/${fileName}`;
	registerUploadedFile({
		url,
		diskPath: filePath,
		originalName: file.originalname,
		mimeType: file.mimetype,
		size: file.size,
		category: `temp-${category}`,
		tenantSlug: 'tmp',
	});
	return { url, diskPath: filePath };
}

/**
 * Move a file from its temporary path to the final tenant path and return the new URL.
 * If the source doesn't exist (already moved/deleted), returns the original URL unchanged.
 */
export function promoteTempFile(
	diskPath: string,
	tempUrl: string,
	tenantSlug: string,
	category: string,
): string {
	if (!fs.existsSync(diskPath)) return tempUrl;

	const safeSlug = tenantSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'unknown';
	const destSub = `community/${safeSlug}/${category}`;
	const destDir = path.join(assetsDir, destSub);
	if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

	const fileName = path.basename(diskPath);
	const destPath = path.join(destDir, fileName);
	fs.renameSync(diskPath, destPath);
	return `/attached_assets/${destSub}/${fileName}`;
}

/**
 * Delete all temporary files for a given registration code.
 */
export function cleanupTempDir(code: string): void {
	const safeCode = code.replace(/[^a-zA-Z0-9_-]/g, '_');
	const tmpDir = path.join(assetsDir, 'community', 'tmp', safeCode);
	if (fs.existsSync(tmpDir)) {
		fs.rmSync(tmpDir, { recursive: true, force: true });
		console.log(`[temp-upload] Cleaned up temp dir for code ${safeCode}`);
	}
}

/**
 * Run periodic cleanup of expired temporary uploads.
 * Deletes disk files and PostgreSQL metadata for uploads past their TTL.
 */
export async function runTempUploadCleanup(): Promise<number> {
	try {
		const { TempUpload } = await import('../db/models');
		const expired = await TempUpload.find({
			consumedAt: null,
			expiresAt: { $lt: new Date() },
		}).lean();

		let cleaned = 0;
		const codeDirs = new Set<string>();

		for (const doc of expired) {
			const d = doc as any;
			if (d.diskPath && fs.existsSync(d.diskPath)) {
				try { fs.unlinkSync(d.diskPath); } catch {}
			}
			if (d.code) codeDirs.add(d.code);
			cleaned++;
		}

		if (expired.length > 0) {
			await TempUpload.deleteMany({
				_id: { $in: expired.map((d: any) => d._id) },
			});
		}

		Array.from(codeDirs).forEach((c) => {
			cleanupTempDir(c);
		});

		if (cleaned > 0) {
			console.log(`[temp-upload] TTL cleanup: removed ${cleaned} expired file(s)`);
		}
		return cleaned;
	} catch (err) {
		console.warn('[temp-upload] TTL cleanup error:', err);
		return 0;
	}
}

export { TEMP_UPLOAD_TTL_MS };

// ── Bukti pembayaran toko ──
// Disimpan di database (koleksi StorePaymentProof), BUKAN di disk/uploads: repo GitHub publik &
// folder uploads ikut auto-push media, sedangkan bukti bayar berisi data pribadi pembeli.

/** Multer khusus bukti bayar: gambar saja, maks 5 MB. */
export const paymentProofUploadMiddleware = multer({
	storage,
	limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

/**
 * Proses bukti bayar → WebP (EXIF/GPS dibuang oleh pipeline sharp, maks 1600×2400).
 * File yang tidak bisa di-decode sebagai gambar (mis. file lain berekstensi .jpg) ditolak.
 */
export async function processStorePaymentProof(file: Express.Multer.File): Promise<Buffer> {
	if (!isProcessableImage(file.mimetype, file.originalname)) throw new Error('INVALID_IMAGE');
	try {
		return await processImage(file.buffer, { quality: 78, maxWidth: 1600, maxHeight: 2400, format: 'webp' });
	} catch {
		throw new Error('INVALID_IMAGE');
	}
}
