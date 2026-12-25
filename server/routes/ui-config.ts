import { isUiSection, resolveUiConfig, UI_SECTION_PERMISSION } from '@shared/ui-config';
import { UI_SECTION_SCHEMAS } from '@shared/ui-config-schema';
import { Router, type Request } from 'express';
import { authenticate, requirePermission } from '../auth';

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

	router.put(
		'/api/settings/ui/:section',
		authenticate,
		(req, res, next) => {
			const { section } = req.params;
			if (!isUiSection(section)) return res.status(404).json(fail('UNKNOWN_SECTION', 'Bagian pengaturan tidak dikenal'));
			return requirePermission(UI_SECTION_PERMISSION[section])(req, res, next);
		},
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
				const updated = await resolveStorage(req).updateSettings({ [`uiConfig.${section}`]: parsed.data });
				await refreshSettingsCache(req, updated);
				const lean = typeof updated?.toObject === 'function' ? updated.toObject() : updated;
				return res.json({ success: true, message: 'Pengaturan tampilan disimpan', data: resolveUiConfig(lean?.uiConfig) });
			} catch (error) {
				console.error('Update ui config error:', error);
				return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal menyimpan. Coba lagi.'));
			}
		},
	);

	// Data divisi untuk halaman publik: urutan, warna, dan keterangan yang diatur di tab Divisi.
	router.get('/api/organization/divisions/:period', async (req, res) => {
		const period = String(req.params.period || '').trim();
		if (!/^\d{4}-\d{4}$/.test(period)) return res.status(400).json(fail('VALIDATION_ERROR', 'Periode harus berformat YYYY-YYYY'));
		try {
			const divisions: any[] = await resolveStorage(req).getAllDivisions(period);
			return res.json({
				success: true,
				message: 'OK',
				data: divisions
					.filter((d) => d.isActive !== false)
					.map((d) => ({
						name: d.name,
						displayName: d.displayName,
						description: d.description || '',
						color: d.color || '',
						logo: d.logo || '',
						positions: Array.from(d.positions || []),
						sortOrder: d.sortOrder ?? 0,
					})),
			});
		} catch (error) {
			console.error('Get public divisions error:', error);
			return res.status(500).json(fail('INTERNAL_ERROR', 'Gagal memuat divisi'));
		}
	});

	return router;
}
