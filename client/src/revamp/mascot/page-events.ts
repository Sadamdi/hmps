import type { OtakEnco } from './brain';
import { readPocket, writePocket } from './pocket';
import type { ReactionName } from './scene-lines';

const SEARCH = 'input[type="search"],input[role="combobox"],input[inputmode="search"]';
const WRITING = 'textarea,[contenteditable="true"]';

/**
 * Menyambungkan kejadian di halaman ke Enco. Hanya memakai peristiwa bawaan browser,
 * jadi berlaku di semua halaman tanpa menyentuh komponennya. Isi ketikan tidak pernah dibaca.
 */
export function watchPage(getBrain: () => OtakEnco | null, react: (name: ReactionName) => void, arrive: (heading: HTMLElement) => void, linger: (el: Element) => void): () => void {
	const stop = new AbortController();
	const { signal } = stop;
	const tell: OtakEnco['kabari'] = (event, detail) => getBrain()?.kabari(event, detail);

	document.addEventListener(
		'focusin',
		({ target }) => {
			if (!(target instanceof HTMLElement) || target.matches('input[type="password"]') || target.closest('.eh,[data-chat-panel]')) return;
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

	// Gulirannya berhenti di bagian yang belum pernah dilihat: Enco boleh mengomentarinya atau mengagetkan dari baliknya
	let rest = 0;
	const met = new WeakSet<Element>();
	window.addEventListener(
		'scroll',
		() => {
			window.clearTimeout(rest);
			rest = window.setTimeout(() => {
				const heading = Array.from(document.querySelectorAll<HTMLElement>('main h2,main h3')).find((el) => {
					if (met.has(el) || el.closest('[role="dialog"],form,.eh,[data-private],[data-enco-skip]')) return false;
					const r = el.getBoundingClientRect();
					return r.width > 40 && r.top > innerHeight * 0.12 && r.bottom < innerHeight * 0.75;
				});
				if (heading) {
					met.add(heading);
					return arrive(heading);
				}
				// HP tidak punya kursor: yang di tengah layar dianggap sedang dilihat
				if (matchMedia('(hover: none)').matches) document.elementsFromPoint(innerWidth / 2, innerHeight * 0.45).filter((e) => !e.closest('.eh')).slice(0, 1).forEach(linger);
			}, 650);
		},
		{ signal, passive: true },
	);
	signal.addEventListener('abort', () => window.clearTimeout(rest));
	// Kursor diam di satu kartu, foto, atau tulisan: pengunjung sedang memperhatikannya
	let dwell = 0;
	document.addEventListener(
		'pointermove',
		(e) => {
			window.clearTimeout(dwell);
			if (e.pointerType !== 'mouse' || !(e.target instanceof Element) || e.target.closest('.eh')) return;
			const { target } = e;
			dwell = window.setTimeout(() => target.isConnected && linger(target), 900);
		},
		{ signal, passive: true },
	);
	signal.addEventListener('abort', () => window.clearTimeout(dwell));

	const root = document.documentElement;
	let dark = root.classList.contains('dark');
	const theme = new MutationObserver(() => {
		const now = root.classList.contains('dark');
		if (now === dark) return;
		dark = now;
		tell(dark ? 'malam' : 'siang');
	});
	theme.observe(root, { attributes: true, attributeFilter: ['class'] });

	watchActions(react, signal);

	return () => {
		stop.abort();
		theme.disconnect();
	};
}

/** Tombol dikenali dari namanya sendiri, jadi halaman baru ikut ditanggapi tanpa menambah apa pun. Diperiksa dari atas. */
const BUTTONS: [RegExp, ReactionName][] = [
	[/tandai|bookmark|baca nanti/, 'bookmark'],
	[/\b(suka|sukai|like|favorit)\b/, 'like'],
	[/bagikan|share|salin tautan/, 'share'],
	[/unduh|download/, 'download'],
	[/saring|filter|urutkan/, 'filter'],
	[/perbesar|zoom|lihat foto/, 'zoom'],
	[/komentar|balas/, 'comment'],
	[/\bikuti\b|follow/, 'follow'],
];
/** Jeda supaya Enco tidak menyela terus: antar tanggapan apa pun, dan untuk tanggapan yang sama. */
const GAP = 7_000;
const SAME_GAP = 40_000;

function watchActions(react: (name: ReactionName) => void, signal: AbortSignal) {
	let last = 0;
	const lastOf: Partial<Record<ReactionName, number>> = {};
	const tell = (name: ReactionName) => {
		const now = Date.now();
		if (now - last < GAP || now - (lastOf[name] ?? 0) < SAME_GAP) return;
		last = lastOf[name] = now;
		react(name);
	};
	const on = (target: EventTarget, type: string, run: (e: any) => void) => target.addEventListener(type, run, { signal, passive: true, capture: true });

	let taps: { x: number; y: number; at: number }[] = [];
	on(document, 'click', (e: MouseEvent) => {
		const target = e.target instanceof Element ? e.target : null;
		if (!target || target.closest('.eh')) return;
		const now = Date.now();
		taps = [...taps.filter((t) => now - t.at < 1500 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 40), { x: e.clientX, y: e.clientY, at: now }];
		if (taps.length === 5) return tell('rage');
		const el = target.closest<HTMLElement>('button,a,summary,[role="tab"],[role="checkbox"],[role="switch"]');
		if (!el) return;
		if (el.matches('[role="tab"]')) return tell('tab');
		if (el.matches('summary')) return tell('open');
		if (el.matches('[role="checkbox"],[role="switch"]')) return tell('check');
		const name = (el.getAttribute('aria-label') || el.title || el.textContent || '').slice(0, 60).toLowerCase();
		const known = BUTTONS.find(([pattern]) => pattern.test(name));
		if (known) return tell(known[1]);
		if (el instanceof HTMLAnchorElement) {
			if (el.hasAttribute('download')) tell('download');
			else if (/^https?:$/.test(el.protocol) && el.host !== location.host) tell('outside');
		}
	});
	on(document, 'play', () => tell('play'));
	on(document, 'pause', (e) => !(e.target as HTMLMediaElement).ended && tell('pause'));
	on(document, 'paste', () => tell('paste'));
	on(document, 'submit', (e) => !(e.target as HTMLElement).matches('[role="search"]') && tell('submit'));
	on(document, 'change', ({ target }) => {
		if (!(target instanceof HTMLInputElement)) return;
		if (target.type === 'file') tell('upload');
		else if (target.type === 'checkbox') tell('check');
	});
	on(document, 'dragover', (e: DragEvent) => e.dataTransfer?.types.includes('Files') && tell('drop'));
	on(document, 'fullscreenchange', () => document.fullscreenElement && tell('fullscreen'));
	on(window, 'beforeprint', () => tell('print'));
	if (screen.orientation) on(screen.orientation, 'change', () => tell('rotate'));

	let dialog: Element | null = null;
	on(document, 'focusin', ({ target }) => {
		const now = target instanceof Element ? target.closest('[role="dialog"]') : null;
		if (now && now !== dialog) tell('dialog');
		dialog = now;
	});

	let selectTimer = 0;
	on(document, 'selectionchange', () => {
		window.clearTimeout(selectTimer);
		selectTimer = window.setTimeout(() => {
			const s = getSelection();
			if (s && !s.isCollapsed && s.toString().length > 12) tell('select');
		}, 800);
	});

	let width = innerWidth;
	let resizeTimer = 0;
	on(window, 'resize', () => {
		window.clearTimeout(resizeTimer);
		resizeTimer = window.setTimeout(() => {
			if (Math.abs(innerWidth - width) > 220) tell('resize');
			width = innerWidth;
		}, 500);
	});

	// Gulir: terlalu cepat, sampai separuh, dan kembali ke puncak
	let from = { y: scrollY, at: 0 };
	let deepest = 0;
	let halfOf = '';
	on(window, 'scroll', () => {
		const now = Date.now();
		if (now - from.at > 900) from = { y: scrollY, at: now };
		else if (Math.abs(scrollY - from.y) > innerHeight * 6) tell('fast');
		deepest = Math.max(deepest, scrollY);
		const room = document.documentElement.scrollHeight - innerHeight;
		if (halfOf !== location.pathname && room > innerHeight * 4 && scrollY > room / 2 && scrollY < room * 0.7) {
			halfOf = location.pathname;
			tell('halfway');
		}
		if (scrollY < 40 && deepest > innerHeight * 3) {
			deepest = 0;
			tell('top');
		}
	});

	// Lama di halaman yang sama, dan sering berpindah-pindah
	let path = location.pathname;
	let since = Date.now();
	let moves: number[] = [];
	const watch = window.setInterval(() => {
		if (document.hidden) return;
		const now = Date.now();
		if (location.pathname !== path) {
			path = location.pathname;
			since = now;
			moves = [...moves.filter((t) => now - t < 45_000), now];
			if (moves.length === 6) tell('wander');
		} else if (now - since > 6 * 60_000) {
			since = now;
			tell('linger');
		}
	}, 1000);
	signal.addEventListener('abort', () => window.clearInterval(watch));

	const nav = navigator as Navigator & { connection?: { effectiveType?: string }; getBattery?: () => Promise<{ level: number; charging: boolean }> };
	const later = window.setTimeout(() => {
		const visit = countVisit();
		if (visit) tell(visit);
		else if (/2g/.test(nav.connection?.effectiveType ?? '')) tell('slow');
		else nav.getBattery?.().then((b) => !signal.aborted && !b.charging && b.level <= 0.15 && tell('battery')).catch(() => {});
	}, 12_000);
	signal.addEventListener('abort', () => window.clearTimeout(later));
}

const VISITS_KEY = 'hmps-enco-kunjungan';
/** Kunjungan dihitung di perangkat ini saja; jarak kurang dari 30 menit masih kunjungan yang sama. */
function countVisit(): ReactionName | null {
	const saved = readPocket(VISITS_KEY);
	const now = Date.now();
	const before = Number.isFinite(saved?.last) && Number.isFinite(saved?.count) ? (saved as { last: number; count: number }) : null;
	if (before && now - before.last < 30 * 60_000) {
		writePocket(VISITS_KEY, { ...before, last: now });
		return null;
	}
	const count = (before?.count ?? 0) + 1;
	writePocket(VISITS_KEY, { count, last: now });
	if (!before) return null;
	if (count % 10 === 0) return 'regular';
	return new Date(now - 86_400_000).toDateString() === new Date(before.last).toDateString() ? 'streak' : 'again';
}
