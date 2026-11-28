/**
 * Smooth scroll ke section beranda yang tahan terhadap layout shift.
 *
 * Section beranda banyak yang lazy (Suspense, gambar, AOS refresh), sehingga tinggi halaman
 * berubah saat animasi berjalan. `scrollIntoView` sekali jalan lalu berhenti di posisi basi
 * ("scroll lalu stuck"). Helper ini mengukur ulang target setelah scroll berhenti dan
 * mengoreksi beberapa kali, serta langsung mundur bila pengguna scroll sendiri.
 */

// Bagian di atas tujuan masih bisa memuat data beberapa detik setelah gulir selesai
const MAX_DURATION_MS = 7000;
const SETTLE_MS = 140;
const MAX_CORRECTIONS = 12;

let activeCancel: (() => void) | null = null;

function targetTop(el: HTMLElement): number {
	const margin = parseFloat(getComputedStyle(el).scrollMarginTop || '0') || 0;
	const max = document.documentElement.scrollHeight - window.innerHeight;
	return Math.max(0, Math.min(max, el.getBoundingClientRect().top + window.scrollY - margin));
}

export function scrollToSection(id: string): boolean {
	const el = document.getElementById(id);
	if (!el) {
		// Bagian beranda belum dibangun: minta dibangun, lalu gulir setelah ada
		if (!document.querySelector('[data-lazy-pending]')) return false;
		window.dispatchEvent(new Event('hmps:mount-all'));
		let tries = 0;
		const wait = () => {
			if (document.getElementById(id)) return void scrollToSection(id);
			if (++tries < 40) window.setTimeout(wait, 100);
		};
		window.setTimeout(wait, 100);
		return true;
	}
	if (document.querySelector('[data-lazy-pending]')) window.dispatchEvent(new Event('hmps:mount-all'));

	activeCancel?.();
	const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
	const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';

	let cancelled = false;
	let corrections = 0;
	let lastY = window.scrollY;
	let lastMoveAt = performance.now();
	const startedAt = lastMoveAt;
	let raf = 0;

	const cleanup = () => {
		cancelled = true;
		cancelAnimationFrame(raf);
		window.removeEventListener('wheel', onUserInput);
		window.removeEventListener('touchstart', onUserInput);
		window.removeEventListener('pointerdown', onUserInput);
		window.removeEventListener('keydown', onKey);
		if (activeCancel === cleanup) activeCancel = null;
	};
	// Pengguna mengambil alih → berhenti mengoreksi (tidak pernah "melawan" scroll manual)
	const onUserInput = () => cleanup();
	const onKey = (e: KeyboardEvent) => {
		if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) cleanup();
	};
	window.addEventListener('wheel', onUserInput, { passive: true });
	window.addEventListener('touchstart', onUserInput, { passive: true });
	window.addEventListener('keydown', onKey);
	// Klik atau seret bilah gulir juga berarti pengguna mengambil alih
	window.addEventListener('pointerdown', onUserInput, { passive: true });
	activeCancel = cleanup;

	window.scrollTo({ top: targetTop(el), behavior });

	const tick = (now: number) => {
		if (cancelled) return;
		if (now - startedAt > MAX_DURATION_MS) return cleanup();
		const y = window.scrollY;
		if (Math.abs(y - lastY) > 0.5) {
			lastY = y;
			lastMoveAt = now;
		} else if (now - lastMoveAt > SETTLE_MS) {
			// Scroll berhenti: cek apakah target bergeser karena konten di atasnya baru dimuat
			const top = targetTop(el);
			if (corrections >= MAX_CORRECTIONS) return cleanup();
			lastMoveAt = now;
			// Sudah pas: tetap diawasi sampai batas waktu, karena konten di atasnya bisa bertambah belakangan
			if (Math.abs(top - y) > 4) {
				corrections++;
				window.scrollTo({ top, behavior });
			}
		}
		raf = requestAnimationFrame(tick);
	};
	raf = requestAnimationFrame(tick);
	return true;
}
