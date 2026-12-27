/** Tempat sampah berkas unggahan. Hanya owner situs utama. */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, authorize, mainOnly } from '../auth';
import { listTrash, restoreTrash } from '../lib/media-trash';
import { filesHeldByContent, readMediaCleanup, runMediaCleanup, saveMediaCleanup } from '../services/media-cleanup';

const router = Router();
router.use(authenticate, authorize(['owner']), mainOnly);

async function summary() {
	const held = await filesHeldByContent();
	const files = listTrash();
	const loose = files.filter((f) => !held.has(f.path));
	const config = await readMediaCleanup();
	return {
		...config,
		files: files.length,
		bytes: files.reduce((n, f) => n + f.size, 0),
		loose: loose.length,
		items: loose
			.sort((a, b) => b.day.localeCompare(a.day) || a.path.localeCompare(b.path))
			.slice(0, 200)
			.map(({ key, path, day, size }) => ({ key, path, day, size })),
	};
}

const fail = (res: any, error: unknown, message: string) => {
	console.error('[Media]', message, error);
	res.status(500).json({ success: false, message, error: { code: 'MEDIA_TRASH_FAILED', details: [] } });
};

router.get('/', async (_req, res) => {
	try {
		res.json({ success: true, message: 'OK', data: await summary() });
	} catch (error) {
		fail(res, error, 'Gagal membaca tempat sampah');
	}
});

const configSchema = z.object({ enabled: z.boolean().optional(), days: z.number().int().min(1).max(365).optional() }).strict();
router.put('/', async (req, res) => {
	const body = configSchema.safeParse(req.body);
	if (!body.success) return res.status(400).json({ success: false, message: 'Lama simpan harus 1 sampai 365 hari', error: { code: 'VALIDATION_ERROR', details: [] } });
	try {
		await saveMediaCleanup(body.data);
		res.json({ success: true, message: 'Pengaturan disimpan', data: await summary() });
	} catch (error) {
		fail(res, error, 'Gagal menyimpan pengaturan');
	}
});

router.post('/run', async (_req, res) => {
	try {
		const run = await runMediaCleanup();
		if (run.error) return res.status(409).json({ success: false, message: run.error, error: { code: 'CLEANUP_STOPPED', details: [] } });
		res.json({ success: true, message: 'Selesai', data: await summary() });
	} catch (error) {
		fail(res, error, (error as Error).message || 'Pembersihan gagal');
	}
});

const restoreSchema = z.object({ keys: z.array(z.string().max(600)).min(1).max(200) }).strict();
router.post('/restore', async (req, res) => {
	const body = restoreSchema.safeParse(req.body);
	if (!body.success) return res.status(400).json({ success: false, message: 'Pilih berkasnya', error: { code: 'VALIDATION_ERROR', details: [] } });
	try {
		// Hanya kunci yang benar-benar ada di tempat sampah; jalur dari klien tidak pernah dipakai langsung
		const wanted = new Set(body.data.keys);
		const restored = listTrash().filter((f) => wanted.has(f.key) && restoreTrash(f, { touch: true })).length;
		res.json({ success: true, message: `${restored} berkas dikembalikan`, data: await summary() });
	} catch (error) {
		fail(res, error, 'Gagal mengembalikan berkas');
	}
});

export default router;
