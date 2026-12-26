import type { OtakEnco } from './brain';

const SEARCH = 'input[type="search"],input[role="combobox"],input[inputmode="search"]';
const WRITING = 'textarea,[contenteditable="true"]';

/**
 * Menyambungkan kejadian di halaman ke Enco. Hanya memakai peristiwa bawaan browser,
 * jadi berlaku di semua halaman tanpa menyentuh komponennya. Isi ketikan tidak pernah dibaca.
 */
export function watchPage(getBrain: () => OtakEnco | null): () => void {
	const stop = new AbortController();
	const { signal } = stop;
	const tell: OtakEnco['kabari'] = (event, detail) => getBrain()?.kabari(event, detail);

	document.addEventListener(
		'focusin',
		({ target }) => {
			if (!(target instanceof HTMLElement) || target.matches('input[type="password"]')) return;
			if (target.matches(SEARCH)) tell('mencari', target);
			else if (target.matches(WRITING)) tell('menulis');
			else if (target.matches('input,select')) tell('isi', target);
		},
		{ signal },
	);
	document.addEventListener(
		'focusout',
		() => {
			getBrain()?.selesai('mencari');
			getBrain()?.selesai('menulis');
		},
		{ signal },
	);
	// Isian wajib yang masih kosong: browser menandainya lewat peristiwa ini
	let invalidAt = 0;
	document.addEventListener(
		'invalid',
		() => {
			if (Date.now() - invalidAt < 1500) return;
			invalidAt = Date.now();
			tell('salah');
		},
		{ signal, capture: true },
	);
	document.addEventListener('copy', () => tell('salin'), { signal });
	window.addEventListener('offline', () => tell('luring'), { signal });
	window.addEventListener('online', () => tell('daring'), { signal });

	let leftAt = 0;
	document.addEventListener(
		'visibilitychange',
		() => {
			if (document.hidden) leftAt = Date.now();
			else if (leftAt && Date.now() - leftAt > 90_000) tell('kembali');
		},
		{ signal },
	);

	// Sampai di dasar halaman panjang: sekali per halaman
	let finished = '';
	window.addEventListener(
		'scroll',
		() => {
			const { scrollHeight } = document.documentElement;
			if (finished === location.pathname || scrollHeight < innerHeight * 3 || scrollY + innerHeight < scrollHeight - 24) return;
			finished = location.pathname;
			tell('bawah');
		},
		{ signal, passive: true },
	);

	const root = document.documentElement;
	let dark = root.classList.contains('dark');
	const theme = new MutationObserver(() => {
		const now = root.classList.contains('dark');
		if (now === dark) return;
		dark = now;
		tell(dark ? 'malam' : 'siang');
	});
	theme.observe(root, { attributes: true, attributeFilter: ['class'] });

	return () => {
		stop.abort();
		theme.disconnect();
	};
}
