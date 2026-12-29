import type { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import swaggerUi from 'swagger-ui-express';

/** Halaman `/api-docs` menampilkan `docs/openapi.json`, dokumen yang sama dengan yang diperbarui tiap ada endpoint baru. */
export function setupSwagger(app: Express) {
	let document: Record<string, any>;
	try {
		document = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'docs/openapi.json'), 'utf8'));
	} catch (error) {
		console.error('[Swagger] docs/openapi.json tidak terbaca, /api-docs tidak dipasang:', (error as Error).message);
		return;
	}
	// "Try it out" memakai alamat situs yang sedang dibuka
	document.servers = [{ url: '/' }];
	app.get('/api-docs/spec', (_req, res) => res.json(document));
	// Skrip pembukanya memuat seluruh dokumen dan disimpan CDN berjam-jam, jadi alamatnya ikut versi
	const page = swaggerUi
		.generateHTML(document, { customSiteTitle: 'API HIMATIF ENCODER', swaggerOptions: { docExpansion: 'none', filter: true, tagsSorter: 'alpha', operationsSorter: 'alpha' } })
		.replace('swagger-ui-init.js', `swagger-ui-init.js?v=${document.info?.version ?? ''}`);
	app.use('/api-docs', swaggerUi.serve, (_req: Request, res: Response) => res.type('html').send(page));
}
