import type { IntroSeason } from '@shared/season-intro';
import type { UiConfig } from '@shared/ui-config';

interface IntroConfig extends IntroSeason {
	sky: Pick<UiConfig['sky'], 'mode' | 'starts'>;
	name: string;
	line: string;
	logo: string;
	/** Gambar siang dan malam tiap tempat */
	places: string[][];
	enco: UiConfig['opening']['encoShow'];
	walk: string[];
	/** Berdiri menyapa: gambar diam, lalu gambar bergeraknya */
	hello: string;
	wave: string;
}
interface IntroPlayer {
	play(config: IntroConfig, options: { host?: HTMLElement; short?: boolean; done?: () => void }): { skip: () => void; stop: () => void };
}
declare global {
	interface Window {
		HimatifIntro?: IntroPlayer;
	}
}

/** Pemutar pembuka situs untuk pratinjau dashboard; di situs, server yang menyisipkannya (server/services/site-intro.ts). */
export async function loadIntro(): Promise<IntroPlayer> {
	if (!window.HimatifIntro) {
		const [js, css] = await Promise.all([import('../../public/assets/intro/intro.js?raw'), import('../../public/assets/intro/intro.css?raw')]);
		document.head.append(Object.assign(document.createElement('style'), { textContent: css.default }), Object.assign(document.createElement('script'), { textContent: js.default }));
	}
	if (!window.HimatifIntro) throw new Error('intro');
	return window.HimatifIntro;
}
