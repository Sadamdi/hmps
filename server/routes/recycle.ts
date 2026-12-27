/** Sampah konten. Yang boleh melihat dan mengembalikan ditentukan izin menu asalnya; hapus permanen hanya owner. */
import { Router, type Request, type Response } from 'express';
import fs from 'fs';
import { authenticate } from '../auth';
import { processImage } from '../image-processor';
import { mainStorage } from '../main-storage';
import { readMediaCleanup } from '../services/media-cleanup';
import { canSee, deleteEntry, findEntry, listEntries, pictureOf, RecycleError, restoreEntry, type BinEntry } from '../services/recycle-bin';

const router = Router();
router.use(authenticate);

const fail = (res: Response, status: number, message: string, code: string) => res.status(status).json({ success: false, message, error: { code, details: [] } });
const me = (req: Request) => String((req.user as any)?._id || '');
const permissionsOf = (req: Request): Promise<string[]> => ((req as any).tenantStorage || mainStorage).getUserPermissions(me(req));

/** Catatan yang tidak boleh dilihat dijawab sama seperti yang tidak ada. */
async function allowed(req: Request, res: Response): Promise<BinEntry | null> {
	const entry = await findEntry(req, req.params.id);
	if (entry && canSee(entry, me(req), await permissionsOf(req))) return entry;
	fail(res, 404, 'Tidak ada di Sampah', 'NOT_FOUND');
	return null;
}
const run = (handler: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) =>
	handler(req, res).catch((e) => {
		if (e instanceof RecycleError) return fail(res, e.status, e.message, 'RESTORE_REFUSED');
		console.error('[Sampah]', e);
		if (!res.headersSent) fail(res, 500, 'Gagal memproses Sampah', 'RECYCLE_FAILED');
	});

router.get('/', run(async (req, res) => {
	const [rows, { days, enabled }] = await Promise.all([listEntries(req, me(req), await permissionsOf(req)), readMediaCleanup()]);
	const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
	const kind = String(req.query.kind || '');
	const shown = kind ? rows.filter((r) => r.kind === kind) : rows;
	const counts: Record<string, number> = {};
	for (const r of rows) counts[r.kind] = (counts[r.kind] || 0) + 1;
	res.json({
		success: true,
		message: 'OK',
		data: shown.slice((page - 1) * 30, page * 30).map((e) => ({
			id: String(e._id), type: e.type, kind: e.kind, title: e.title, at: e.at, by: e.by.id === me(req) ? 'Anda' : e.by.name, role: e.by.role,
			place: e.piece ? { one: 'Sampul', list: 'Daftar gambar dan lampiran', html: 'Di dalam tulisan' }[e.piece.type] : '',
			name: e.piece?.value?.name || '', files: e.files.length, picture: e.files.some((f) => /\.(jpe?g|png|webp|gif|avif)$/i.test(f)),
			until: new Date(new Date(e.at).getTime() + days * 86_400_000),
		})),
		meta: { page, limit: 30, total: shown.length, counts, days, enabled, canPurge: (req.user as any)?.role === 'owner' },
	});
}));

router.get('/:id/picture', run(async (req, res) => {
	const entry = await allowed(req, res);
	if (!entry) return;
	const file = pictureOf(entry);
	if (!file) return fail(res, 404, 'Tidak ada gambar', 'NOT_FOUND');
	const small = await processImage(await fs.promises.readFile(file), { maxWidth: 320, maxHeight: 320, quality: 70, format: 'webp' });
	res.setHeader('Cache-Control', 'private, max-age=3600');
	res.type('image/webp').send(small);
}));

router.post('/:id/restore', run(async (req, res) => {
	const entry = await allowed(req, res);
	if (!entry) return;
	const { message, lost } = await restoreEntry(req, entry);
	res.json({ success: true, message: lost ? `${message}, tetapi ${lost} berkasnya sudah terhapus permanen` : message, data: { lost } });
}));

router.delete('/:id', run(async (req, res) => {
	if ((req.user as any)?.role !== 'owner') return fail(res, 403, 'Hapus permanen hanya untuk owner', 'FORBIDDEN');
	const entry = await allowed(req, res);
	if (!entry) return;
	await deleteEntry(req, entry);
	res.json({ success: true, message: 'Dihapus permanen', data: null });
}));

export default router;
