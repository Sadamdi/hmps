import { HAT_HEIGHT } from './hat-height';
import { SEASON_ASSETS, sceneImage, type ActiveSeason } from './seasons';

export interface IntroSeason {
	/** Ucapan pengganti baris keterangan */
	line?: string;
	/** Hiasan siang dan malam untuk petak genap dan ganjil */
	deco?: string[][];
	walk?: string[];
	hello?: string;
	wave?: string;
	/** Pembesaran gambar bertopi saat berjalan dan menyapa, supaya badannya tetap seukuran */
	scale?: [walk: number, wave: number];
}

/** Bagian pembuka situs yang berubah menurut tema musiman. */
export function introSeason(season: ActiveSeason | null, hats: boolean): IntroSeason {
	if (!season) return {};
	const { def } = season;
	const out: IntroSeason = { line: season.greet };
	if (def.scene) out.deco = [0, 1].map((i) => [sceneImage(def, i, false, true), sceneImage(def, i, true, true)]);
	if (hats && def.hat) {
		const file = `${SEASON_ASSETS}/${def.hat}`;
		const size = HAT_HEIGHT[def.hat];
		Object.assign(out, { walk: Array.from({ length: 8 }, (_, i) => `${file}-walk${i}.webp`), hello: `${file}-wave.webp`, wave: `${file}-wave-move.webp`, scale: [size.walk, size.wave] });
	}
	return out;
}
