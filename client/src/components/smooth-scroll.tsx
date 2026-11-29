import { useEffect } from 'react';
import { useLocation } from 'wouter';

/** Halaman kerja (dashboard, editor) tetap memakai scroll bawaan. */
const NATIVE_ROUTES = /\/(dashboard|login|register|verifikasi)(\/|$)|\/karya\/editor/;

/**
 * Scroll halus (Lenis) hanya untuk perangkat dengan mouse. HP tetap memakai scroll bawaan,
 * dan pengguna yang meminta "kurangi gerakan" tidak terkena. Kodenya diunduh terpisah.
 */
export default function SmoothScroll() {
	const [location] = useLocation();
	const enabled = !NATIVE_ROUTES.test(location);

	useEffect(() => {
		if (!enabled) return;
		const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (!mouse || reduced) return;

		let lenis: { destroy: () => void } | null = null;
		let cancelled = false;
		void Promise.all([import('lenis'), import('lenis/dist/lenis.css')]).then(([{ default: Lenis }]) => {
			if (cancelled) return;
			lenis = new Lenis({
				autoRaf: true,
				lerp: 0.12,
				// Area yang punya scroll sendiri (chat, daftar, dialog) tetap bisa digulir.
				allowNestedScroll: true,
				prevent: (node: Element) =>
					document.body.hasAttribute('data-scroll-locked') || !!node.closest('[role="dialog"]'),
			});
		});
		return () => {
			cancelled = true;
			lenis?.destroy();
		};
	}, [enabled]);

	return null;
}
