import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Get root directory for cross-platform compatibility
const rootDir = process.cwd();

export default defineConfig({
	plugins: [react()],
	resolve: {
		alias: {
			'@db': path.resolve(rootDir, 'db'),
			'@': path.resolve(rootDir, 'client', 'src'),
			'@shared': path.resolve(rootDir, 'shared'),
			'@assets': path.resolve(rootDir, 'attached_assets'),
		},
	},
	envDir: rootDir,
	server: {
		proxy: {
			'/api': 'http://localhost:5000',
		},
	},
	root: path.resolve(rootDir, 'client'),
	build: {
		outDir: path.resolve(rootDir, 'dist/public'),
		emptyOutDir: true,
		// Dibaca server untuk memanggil berkas halaman lebih awal (server/services/page-preload.ts)
		manifest: true,
		rollupOptions: {
			output: {
				// Ratusan berkas kecil membuat halaman menunggu antrean: ikon disatukan, potongan mungil digabung
				manualChunks: (id) => (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id) ? 'icons' : undefined),
				experimentalMinChunkSize: 24_000,
			},
		},
	},
});
