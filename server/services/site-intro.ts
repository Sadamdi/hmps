/**
 * Menyisipkan pembuka situs ke HTML halaman publik situs utama. Skrip dan gayanya ikut di HTML supaya langsung tampil,
 * tanpa menunggu aplikasi. Isinya dari `uiConfig.opening`, `uiConfig.sky`, dan tema musiman yang sedang berlaku.
 */
import fs from 'fs';
import path from 'path';
import { introSeason } from '@shared/season-intro';
import { jakartaDate, seasonOn } from '@shared/seasons';
import type { UiConfig } from '@shared/ui-config';
import { builtAsset } from './page-preload';

const WORLD = 'src/revamp/world/img';
/** Halaman masuk dan dashboard tidak memakai pembuka */
const SKIP = new Set(['dashboard', 'login', 'register', 'forgot-password', 'error', 'verifikasi', 'daftar']);

let source: { js: string; css: string } | null | undefined;
function readSource() {
	if (source === undefined) {
		const dir = path.resolve(process.cwd(), 'dist', 'public', 'assets', 'intro');
		const read = (name: string) => fs.readFileSync(path.join(dir, name), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s+/gm, '');
		try {
			source = { js: read('intro.js'), css: read('intro.css') };
		} catch {
			source = null; // server pengembangan: tidak ada hasil build
		}
	}
	return source;
}

export function addSiteIntro(html: string, segments: string[], config: Pick<UiConfig, 'opening' | 'sky' | 'seasons'>, logo: string): string {
	const { opening, sky, seasons } = config;
	const page = (segments[0] || '').toLowerCase();
	const code = readSource();
	if (!opening.enabled || !code || SKIP.has(page) || segments.includes('dashboard')) return html;
	const hello = builtAsset(`${WORLD}/enco/wave.webp`);
	const wave = builtAsset(`${WORLD}/enco/move/wave.webp`);
	const walk = Array.from({ length: 8 }, (_, i) => builtAsset(`${WORLD}/enco/walk${i}.webp`));
	const places = opening.places.map((p) => [builtAsset(`${WORLD}/strip/${p}-day.webp`), builtAsset(`${WORLD}/strip/${p}-night.webp`)]);
	if (!hello || !wave || walk.includes('') || places.flat().includes('')) return html;
	const data = JSON.stringify({ sky: { mode: sky.mode, starts: sky.starts }, reload: opening.reload, name: opening.title, line: opening.line, logo, places, enco: opening.encoShow, walk, hello, wave, ...introSeason(seasonOn(jakartaDate(), seasons), seasons.hats) }).replace(/</g, '\\u003c');
	return html.replace('<body>', () => `<body>\n<style>${code.css}</style>\n<script>${code.js}\nHimatifIntro.start(${data})</script>`);
}
