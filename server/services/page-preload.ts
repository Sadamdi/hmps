/**
 * Pemanggilan dini untuk halaman publik. Tanpa ini berkas halaman dimuat bertingkat: skrip utama, lalu halaman,
 * lalu bagiannya, baru datanya. Daftar berkas diambil dari manifest hasil build, jadi namanya selalu cocok.
 */
import fs from 'fs';
import path from 'path';

interface ManifestEntry {
	file: string;
	isEntry?: boolean;
	imports?: string[];
	css?: string[];
}

/** Halaman (segmen pertama alamat) dan berkas yang pasti dipakainya. */
const PAGE_MODULES: Record<string, string[]> = {
	'': ['src/pages/index.tsx'],
	profil: ['src/pages/profil.tsx', 'src/revamp/world/sections.tsx'],
	kelembagaan: ['src/pages/kelembagaan.tsx', 'src/revamp/world/sections.tsx', 'src/revamp/world/team.tsx'],
	berita: ['src/pages/berita/index.tsx'],
	events: ['src/pages/events/index.tsx'],
	library: ['src/pages/library/index.tsx'],
	prodi: ['src/pages/prodi.tsx'],
	'prodi/kuliah-teknik-informatika-uin-malang': ['src/pages/kuliah-teknik-informatika.tsx', 'src/revamp/world/guide.tsx'],
	communities: ['src/pages/communities.tsx'],
	'kebijakan-privasi': ['src/pages/legal.tsx'],
	'ketentuan-layanan': ['src/pages/legal.tsx'],
};
const PAGE_DATA: Record<string, string[]> = { kelembagaan: ['/api/organization/overview'] };

let manifest: Record<string, ManifestEntry> | null | undefined;
function readManifest() {
	if (manifest === undefined) {
		try {
			manifest = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'dist', 'public', '.vite', 'manifest.json'), 'utf-8'));
		} catch {
			manifest = null; // server pengembangan: tidak ada hasil build
		}
	}
	return manifest;
}

/** Alamat gambar hasil build dari letak aslinya; kosong bila belum dibangun. */
export function builtAsset(source: string): string {
	const file = readManifest()?.[source]?.file;
	return file ? `/${file}` : '';
}

const tags = new Map<string, string>();
function tagsFor(page: string): string {
	const known = tags.get(page);
	if (known !== undefined) return known;
	const list = readManifest();
	const scripts = new Set<string>();
	const styles = new Set<string>();
	const visit = (key: string) => {
		const entry = list?.[key];
		// Berkas utama sudah ada di HTML
		if (!entry || entry.isEntry || scripts.has(entry.file)) return;
		scripts.add(entry.file);
		entry.css?.forEach((c) => styles.add(c));
		entry.imports?.forEach(visit);
	};
	(['src/components/public/navbar.tsx', ...(PAGE_MODULES[page] ?? [])]).forEach(visit);
	const html = [
		...['/api/settings', ...(PAGE_DATA[page] ?? [])].map((u) => `<link rel="preload" as="fetch" crossorigin="use-credentials" href="${u}" />`),
		...Array.from(styles, (f) => `<link rel="preload" as="style" crossorigin href="/${f}" />`),
		...Array.from(scripts, (f) => `<link rel="modulepreload" crossorigin href="/${f}" />`),
	].join('\n');
	tags.set(page, html);
	return html;
}

/** Sisipkan pemanggilan dini ke HTML halaman publik situs utama. */
export function addPagePreloads(html: string, segments: string[]): string {
	if (!readManifest()) return html;
	const full = segments.join('/').toLowerCase();
	const page = full in PAGE_MODULES ? full : segments.length ? '-' : '';
	return html.replace('</head>', () => `${tagsFor(page)}\n</head>`);
}
