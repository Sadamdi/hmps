import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';
import { API_ENTITIES, exampleId, RANDOM_MARK } from '@shared/api-examples';
import { authenticateOptional } from './auth';
import { documentFor } from './services/api-examples';

const read = (file: string) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

/**
 * Halaman `/api-docs`. Isinya `docs/openapi.json` (disusun oleh `ops/openapi/build.mts`), dengan contoh yang menunjuk data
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

	app.get('/api-docs/spec', authenticateOptional, async (req, res) => {
		try {
			const made = await documentFor(req, document);
			res.setHeader('Cache-Control', made.personal ? 'private, no-store' : 'public, max-age=300');
			res.setHeader('Vary', 'Cookie');
			res.json(made.document);
		} catch (error) {
			// Contoh dari database gagal dibaca: dokumennya tetap tampil dengan contoh bawaan
			console.warn('[Swagger] contoh bawaan dipakai:', (error as Error).message);
			res.setHeader('Cache-Control', 'no-store');
			res.json(document);
		}
	});
	app.get('/api-docs/bantu.js', (_req, res) => {
		res.setHeader('Cache-Control', 'public, max-age=3600');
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
	app.use('/api-docs', swaggerUi.serve, (_req: Request, res: Response) => res.type('html').send(page));
}
