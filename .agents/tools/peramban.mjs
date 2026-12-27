/**
 * Peramban untuk semua alat di folder ini. playwright-core sengaja tidak menjadi dependensi situs:
 *   npm i --prefix <folder mana saja> playwright-core
 *   PLAYWRIGHT=<folder itu>/node_modules/playwright-core/index.mjs
 * Peramban yang dipakai adalah Edge atau Chrome yang sudah terpasang (PERAMBAN=msedge|chrome).
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const letak = process.env.PLAYWRIGHT;
const { chromium } = await import(letak ? pathToFileURL(path.resolve(letak)).href : 'playwright-core').catch(() => {
	console.error('playwright-core tidak ditemukan. Baca .agents/tools/README.md bagian Persiapan.');
	process.exit(2);
});
/** Kartu grafis asli dipakai supaya hasil 3D sama dengan yang dilihat pengunjung. */
export const buka = () => chromium.launch({ channel: process.env.PERAMBAN || 'msedge', headless: true, args: process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu'] : ['--enable-gpu'] });
