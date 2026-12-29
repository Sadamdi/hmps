import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { API_ENTITIES, exampleId, RANDOM_MARK } from '@shared/api-examples';
import { authenticate, authenticateOptional, requirePermission } from './auth';
import { API_DOCS_PERMISSION } from './division-permissions';
import { mainStorage } from './main-storage';
import { documentFor } from './services/api-examples';

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

const noStore = (_req: Request, res: Response, next: NextFunction) => {
	res.setHeader('Cache-Control', 'private, no-store');
	next();
};
const refused = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>API Docs</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1130;color:#f1f6fa;font:16px/1.6 system-ui,sans-serif}main{max-width:34rem;padding:24px}h1{font-size:1.6rem;margin:0 0 8px}a{color:#7fd3ff}</style></head><body><main><h1>Akunmu belum boleh membuka halaman ini</h1><p>API Docs hanya untuk owner, admin, ketua, wakil ketua, dan Medinfo. Butuh aksesnya? Minta owner memberi izin <b>Buka API Docs</b>.</p><p><a href="/dashboard">Kembali ke dashboard</a></p></main></body></html>`;

/** Halamannya sendiri: yang belum masuk diantar ke login lalu kembali ke sini, yang tidak berizin diberi tahu alasannya. */
async function pageGate(req: Request, res: Response, next: NextFunction) {
	try {
		if (!req.user) return res.redirect(302, `/login?next=${encodeURIComponent('/api-docs/')}`);
		// Akun komunitas tidak ada di data himpunan, jadi izinnya kosong
		const permissions = await mainStorage.getUserPermissions(String(req.user._id));
		if (!permissions.includes(API_DOCS_PERMISSION)) return res.status(403).type('html').send(refused);
		next();
	} catch (error) {
		next(error);
	}
}

/**
 * Halaman `/api-docs`, hanya untuk pengurus berizin `api_docs.view`. Isinya `docs/openapi.json` (disusun oleh `ops/openapi/build.mts`), dengan contoh yang menunjuk data
 * sungguhan dan bantuan dari `docs/api/swagger-bantu.js`.
 */
export function setupSwagger(app: Express) {
	let document: Record<string, any>;
	let helper: string;
	try {
		document = JSON.parse(read('docs/openapi.json'));
		helper = read('docs/api/swagger-bantu.js');
	} catch (error) {
		console.error('[Swagger] dokumen API tidak terbaca, /api-docs tidak dipasang:', (error as Error).message);
		return;
	}
	// "Execute" memakai alamat situs yang sedang dibuka
	document.servers = [{ url: '/' }];
	const version = document.info?.version ?? '';
	const ops = Object.entries<Record<string, any>>(document.paths).flatMap(([at, item]) =>
		Object.entries(item).map(([method, op]) => ({ path: at, method, title: op.summary, ...(op['x-buat'] ? { makes: op['x-buat'] } : {}), ...(op['x-berkas'] ? { files: op['x-berkas'] } : {}) })),
	);
	const data = { live: process.env.NODE_ENV === 'production', random: RANDOM_MARK, ids: Object.fromEntries(API_ENTITIES.map((e) => [e, exampleId(e)])), ops };
	const script = `window.hmpsApiData = ${JSON.stringify(data).replaceAll('<', '\\u003c')};\n${helper}`;

	app.get('/api-docs/spec', noStore, authenticate, requirePermission('api_docs.view'), async (req, res) => {
		try {
			res.json(await documentFor(req, document));
		} catch (error) {
			// Contoh dari database gagal dibaca: dokumennya tetap tampil dengan contoh bawaan
			console.warn('[Swagger] contoh bawaan dipakai:', (error as Error).message);
			res.json(document);
		}
	});
	// Memuat daftar endpoint, jadi dijaga juga
	app.get('/api-docs/bantu.js', noStore, authenticate, requirePermission('api_docs.view'), (_req, res) => {
		res.type('application/javascript').send(script);
	});

	const options = {
		customSiteTitle: 'API HIMATIF ENCODER',
		customJs: `/api-docs/bantu.js?v=${version}`,
		customCss: '.swagger-ui .topbar{display:none}.swagger-ui .info{margin:24px 0}.swagger-ui .opblock-summary-description{text-align:left}',
		swaggerOptions: {
			url: '/api-docs/spec',
			docExpansion: 'none',
			filter: true,
			tryItOutEnabled: true,
			persistAuthorization: true,
			displayRequestDuration: true,
			defaultModelsExpandDepth: -1,
			requestInterceptor: (request: unknown) => (window as any).hmpsApi?.request(request) ?? request,
			responseInterceptor: (response: unknown) => (window as any).hmpsApi?.response(response) ?? response,
		},
	};
	// Skrip pembukanya disimpan CDN berjam-jam, jadi alamatnya ikut versi
	const page = swaggerUi.generateHTML(undefined, options).replace('swagger-ui-init.js', `swagger-ui-init.js?v=${version}`)
		.replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1" />');
	app.use('/api-docs', noStore, authenticateOptional, pageGate, swaggerUi.serve, (_req: Request, res: Response) => res.type('html').send(page));
}
