import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Diminta oleh scroll-to-section saat tujuan belum dibangun. */
export const MOUNT_ALL_EVENT = 'hmps:mount-all';

/**
 * Bagian beranda dibangun saat hampir terlihat (bukan semuanya sekaligus), dan animasinya dijeda saat di luar layar.
 * Sekali dibangun tetap terpasang, sehingga tampilan dan animasi masuk sama seperti sebelumnya.
 */
export function LazyBlock({ eager = false, children }: { eager?: boolean; children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const [mounted, setMounted] = useState(() => eager || typeof IntersectionObserver === 'undefined' || !!window.location.hash);
	const [offscreen, setOffscreen] = useState(false);

	useEffect(() => {
		if (mounted) return;
		const el = ref.current;
		if (!el) return;
		const show = () => setMounted(true);
		const io = new IntersectionObserver(([e]) => e.isIntersecting && show(), { rootMargin: '900px 0px' });
		io.observe(el);
		window.addEventListener(MOUNT_ALL_EVENT, show);
		return () => {
			io.disconnect();
			window.removeEventListener(MOUNT_ALL_EVENT, show);
		};
	}, [mounted]);

	useEffect(() => {
		const el = ref.current;
		if (!el || !mounted || typeof IntersectionObserver === 'undefined') return;
		const io = new IntersectionObserver(([e]) => setOffscreen(!e.isIntersecting), { rootMargin: '150px 0px' });
		io.observe(el);
		return () => io.disconnect();
	}, [mounted]);

	return (
		<div ref={ref} data-offscreen={offscreen || undefined} data-lazy-pending={mounted ? undefined : ''}>
			{mounted ? children : <div style={{ minHeight: 640 }} aria-hidden />}
		</div>
	);
}
