import { isArtSection, isUiSection, resolveUiConfig, UI_SECTION_PERMISSION } from '@shared/ui-config';
import { UI_SECTION_SCHEMAS } from '@shared/ui-config-schema';
import { artImages } from '@shared/world';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { withCampusDays } from '../services/campus-days';
import { authenticate } from '../auth';
import { isProcessableImage } from '../image-processor';
import { uploadLimiter, validateFileUpload } from '../security';
import { deleteFile, isProtectedDefaultImageUrl, tenantCtxFromReq, uploadHandler, uploadMiddleware } from '../upload';

interface UiConfigRouteDeps {
	resolveStorage: (req: Request) => any;
	/** Samakan cache publik `/api/settings` dengan isi database setelah menyimpan. */
	refreshSettingsCache: (req: Request, updated: unknown) => Promise<void>;
}

const fail = (code: string, message: string, details: unknown[] = []) => ({
	success: false,
	message,
	error: { code, details },
});

/** Pengaturan tampilan per bagian. Izin diperiksa di server menurut bagian yang diubah. */
export function createUiConfigRouter({ resolveStorage, refreshSettingsCache }: UiConfigRouteDeps): Router {
	const router = Router();

	/** Cukup punya salah satu izin bagian itu. Izin dibaca ulang dari database situs atau komunitas yang sedang dibuka. */
	const requireSection = async (req: Request, res: Response, next: NextFunction) => {
		const { section } = req.params;
		if (!isUiSection(section)) return res.status(404).json(fail('UNKNOWN_SECTION', 'Bagian pengaturan tidak dikenal'));
		try {
			const own: string[] = await resolveStorage(req).getUserPermissions(String((req.user as { _id?: unknown })?._id || ''));
			if (UI_SECTION_PERMISSION[section].some((p) => own.includes(p))) return next();
			return res.status(403).json(fail('FORBIDDEN', 'Akun ini belum punya izin mengatur bagian ini'));
		} catch (error) {
			console.error('Ui section permission error:', error);
			return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal memeriksa izin. Coba lagi.'));
		}
	};

	// Gambar untuk satu ilustrasi. Berkasnya baru dipakai setelah pengaturannya disimpan.
	router.post(
		'/api/settings/ui/:section/image',
		authenticate,
		requireSection,
		uploadLimiter,
		uploadMiddleware.single('file'),
		validateFileUpload,
		async (req: Request, res: Response) => {
			if (!isArtSection(req.params.section)) return res.status(404).json(fail('UNKNOWN_SECTION', 'Bagian ini tidak memakai gambar'));
			if (!req.file) return res.status(400).json(fail('VALIDATION_ERROR', 'Pilih gambarnya dulu'));
			if (!isProcessableImage(req.file.mimetype, req.file.originalname)) {
				return res.status(400).json(fail('VALIDATION_ERROR', 'Berkas harus berupa gambar (JPG, PNG, WebP, atau HEIC)'));
			}
			try {
				const url = await uploadHandler(req.file, false, 'ilustrasi', undefined, undefined, tenantCtxFromReq(req));
				return res.status(201).json({ success: true, message: 'Gambar terunggah', data: { url } });
			} catch (error) {
				console.error('Upload illustration error:', error);
				return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal mengunggah gambar. Coba lagi.'));
			}
		},
	);

	router.put(
		'/api/settings/ui/:section',
		authenticate,
		requireSection,
		async (req, res) => {
			const { section } = req.params;
			if (!isUiSection(section)) return res.status(404).json(fail('UNKNOWN_SECTION', 'Bagian pengaturan tidak dikenal'));
			const parsed = UI_SECTION_SCHEMAS[section].safeParse(req.body);
			if (!parsed.success) {
				return res.status(400).json(
					fail(
						'VALIDATION_ERROR',
						'Isian belum benar. Periksa lagi lalu simpan.',
						parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
					),
				);
			}
			try {
				const storage = resolveStorage(req);
				const plain = (doc: any) => (typeof doc?.toObject === 'function' ? doc.toObject() : doc);
				const { isTenant, tenantSlug } = tenantCtxFromReq(req);
				const folder = isTenant ? `/uploads/community/${tenantSlug}/ilustrasi/` : '/uploads/ilustrasi/';
				if (artImages(parsed.data).some((url) => !url.startsWith(folder))) {
					return res.status(400).json(fail('VALIDATION_ERROR', 'Gambar harus diunggah dari situs ini'));
				}
				const before = isArtSection(section) ? artImages(plain(await storage.getSettings())?.uiConfig?.[section]) : [];
				const updated = await storage.updateSettings({ [`uiConfig.${section}`]: parsed.data });
				await refreshSettingsCache(req, updated);
				const lean = plain(updated);
				// Gambar yang diganti dihapus, kecuali masih dipakai ilustrasi lain
				const used = new Set(artImages(lean?.uiConfig));
				for (const url of before) {
					if (url.startsWith(folder) && !used.has(url)) await deleteFile(url).catch((e) => console.warn('Hapus ilustrasi lama gagal:', e?.message));
				}
				return res.json({ success: true, message: 'Pengaturan tampilan disimpan', data: resolveUiConfig(await withCampusDays(lean?.uiConfig), isTenant) });
			} catch (error) {
				console.error('Update ui config error:', error);
				return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal menyimpan. Coba lagi.'));
			}
		},
	);

	const publicDivisions = async (storage: any, period: string) =>
		((await storage.getAllDivisions(period)) as any[])
			.filter((d) => d.isActive !== false)
			.map((d) => ({
				name: d.name,
				displayName: d.displayName,
				description: d.description || '',
				color: d.color || '',
				logo: d.logo || '',
				positions: Array.from(d.positions || []),
				sortOrder: d.sortOrder ?? 0,
			}));

	/** Ketua tiap periode yang sudah punya foto sendiri; logo bawaan tidak dihitung sebagai foto. */
	router.get('/api/organization/chairs', async (req, res) => {
		try {
			const storage = resolveStorage(req);
			const periods = ((await storage.getOrganizationPeriods()) as string[]).slice().sort();
			const chairs = await Promise.all(
				periods.map(async (period) => {
					const members: { name: string; position?: string; imageUrl?: string }[] = await storage.getOrganizationMembersByPeriod(period);
					const chair = members.find((m) => /^ketua(\s+(himpunan|umum|komunitas|organisasi|hmps|hmj)\b.*)?$/i.test(String(m.position || '').trim()));
					return chair?.imageUrl && !isProtectedDefaultImageUrl(chair.imageUrl) ? { period, name: chair.name, imageUrl: chair.imageUrl } : null;
				}),
			);
			res.setHeader('Cache-Control', 'public, max-age=60');
			return res.json({ success: true, message: 'OK', data: chairs.filter(Boolean) });
		} catch (error) {
			console.error('Get organization chairs error:', error);
			return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal memuat ketua tiap periode'));
		}
	});

	/** Semua data struktur organisasi satu periode sekaligus, supaya halaman tidak menunggu empat permintaan berurutan. */
	router.get('/api/organization/overview', async (req, res) => {
		const wanted = String(req.query.period || '').trim();
		if (wanted && !/^\d{4}-\d{4}$/.test(wanted)) return res.status(400).json(fail('VALIDATION_ERROR', 'Periode harus berformat YYYY-YYYY'));
		try {
			const storage = resolveStorage(req);
			const periods = ((await storage.getOrganizationPeriods()) as string[]).slice().sort((a, b) => b.localeCompare(a));
			// Periode baru yang belum diisi tidak menggantikan yang lama: pengunjung melihat periode terbaru yang sudah ada orangnya
			let period = periods.includes(wanted) ? wanted : '';
			let members = period ? await storage.getOrganizationMembersByPeriod(period) : [];
			for (const candidate of period ? [] : periods) {
				members = await storage.getOrganizationMembersByPeriod(candidate);
				if (members.length) {
					period = candidate;
					break;
				}
			}
			// Belum ada orangnya sama sekali: divisinya saja yang bisa ditampilkan
			period ||= periods[0] || '';
			const [divisions, positions] = period ? await Promise.all([publicDivisions(storage, period), storage.getPositionsByPeriod(period)]) : [[], []];
			// Yang belum punya foto dikirim tanpa gambar, supaya tampil sebagai papan inisial dan bukan logo bawaan
			const people = members.map((m: any) => {
				const member = typeof m?.toObject === 'function' ? m.toObject() : m;
				return isProtectedDefaultImageUrl(member.imageUrl) ? { ...member, imageUrl: '' } : member;
			});
			return res.json({ success: true, message: 'OK', data: { periods, period, members: people, divisions, positions } });
		} catch (error) {
			console.error('Get organization overview error:', error);
			return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal memuat struktur organisasi'));
		}
	});

	// Data divisi untuk halaman publik: urutan, warna, dan keterangan yang diatur di tab Divisi.
	router.get('/api/organization/divisions/:period', async (req, res) => {
		const period = String(req.params.period || '').trim();
		if (!/^\d{4}-\d{4}$/.test(period)) return res.status(400).json(fail('VALIDATION_ERROR', 'Periode harus berformat YYYY-YYYY'));
		try {
			return res.json({ success: true, message: 'OK', data: await publicDivisions(resolveStorage(req), period) });
		} catch (error) {
			console.error('Get public divisions error:', error);
			return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal memuat divisi'));
		}
	});

	return router;
}
