import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';

/** `y` disimpan sebagai pecahan tinggi layar, supaya tetap masuk akal saat layar diputar. */
type Spot = { side: 'left' | 'right'; /** null = tinggi bawaannya */ y: number | null };

/** Ruang untuk header di atas. */
const TOP = 72;
const GAP = 12;
const DRAG_FROM = 6;
/** Sentuhan harus ditahan sebentar sebelum menggeser tombol; usapan cepat adalah menggulir halaman. */
const HOLD_MS = 220;
/** Dilepas sedekat ini dari tengah layar (pecahan tinggi), tombol yang bawaannya di tengah kembali tepat di tengah. */
const MIDDLE = 0.1;

const read = (key: string): Spot | null => {
	try {
		const spot = JSON.parse(localStorage.getItem(key) || 'null');
		return spot && (spot.side === 'left' || spot.side === 'right') && (spot.y === null || Number.isFinite(spot.y)) ? spot : null;
	} catch {
		return null;
	}
};

/** Batas bawah: di atas bilah menu dashboard bila sedang tampil. */
const lowest = (height: number) => {
	const bar = document.querySelector('[data-enco-floor]')?.getBoundingClientRect();
	return (bar?.height ? bar.top : window.innerHeight) - height - GAP;
};

/**
 * Arah gulir halaman di `html[data-scroll]`, dipakai CSS untuk menepikan tombol melayang.
 * Menggulir ke bawah berarti sedang membaca; ke atas atau sampai puncak halaman, tombolnya kembali; di footer selalu menepi.
 * Dihitung per arah supaya getaran jari tidak membuat tombol bolak-balik.
 */
let scrollUsers = 0;
let lastY = 0;
let run = 0;
const onPageScroll = () => {
	const y = Math.max(0, window.scrollY);
	const step = y - lastY;
	lastY = y;
	run = step > 0 === run > 0 ? run + step : step;
	// Di footer isinya kontak dan tautan yang harus bisa ditekan: tombolnya tetap menepi ke arah mana pun digulir
	const foot = document.querySelector('footer')?.getBoundingClientRect().top ?? Infinity;
	const next = foot < window.innerHeight * 0.6 ? 'down' : y < 80 || run < -12 ? 'up' : run > 24 ? 'down' : null;
	if (next) document.documentElement.dataset.scroll = next;
};
function useScrollDirection() {
	useEffect(() => {
		if (!scrollUsers++) {
			lastY = window.scrollY;
			run = 0;
			window.addEventListener('scroll', onPageScroll, { passive: true });
		}
		return () => {
			if (--scrollUsers) return;
			window.removeEventListener('scroll', onPageScroll);
			delete document.documentElement.dataset.scroll;
		};
	}, []);
}

const clampY = (y: number, height: number) => Math.max(TOP, Math.min(lowest(height), y));

/**
 * Tombol mengambang yang bisa digeser dan diingat posisinya di perangkat ini. Saat dilepas ia menempel ke sisi layar terdekat.
 * `box` dipasang di pembungkus `fixed`, `handle` di tombolnya. Selama `open`, pembungkus kembali ke tinggi bawaannya
 * (hanya sisi kiri/kanannya yang diikuti) supaya panel yang terbuka selalu muat.
 */
export function useFloating(key: string, open: boolean, home: 'middle' | 'bottom' = 'bottom') {
	useScrollDirection();
	const boxRef = useRef<HTMLDivElement>(null);
	const [spot, setSpot] = useState<Spot | null>(() => read(key));
	const [top, setTop] = useState<number | null>(null);
	const drag = useRef<{ x: number; y: number; moved: boolean; at: number; touch: boolean; scrollFrom?: number } | null>(null);
	const justDragged = useRef(false);
	const from = useRef<DOMRect | null>(null);

	useEffect(() => {
		const place = () => setTop(spot?.y != null ? clampY(spot.y * window.innerHeight, 56) : null);
		place();
		window.addEventListener('resize', place);
		return () => window.removeEventListener('resize', place);
	}, [spot]);

	// Dari titik lepas meluncur ke tepi layar
	useLayoutEffect(() => {
		const box = boxRef.current;
		const start = from.current;
		if (!box || !start) return;
		from.current = null;
		box.style.translate = '';
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const end = box.getBoundingClientRect();
		box.animate([{ translate: `${start.left - end.left}px ${start.top - end.top}px` }, { translate: '0 0' }], {
			duration: 220,
			easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
		});
	}, [spot, top]);

	const onPointerDown = useCallback(
		(e: ReactPointerEvent<HTMLElement>) => {
			justDragged.current = false;
			if (open || e.button !== 0 || drag.current) return;
			drag.current = { x: e.clientX, y: e.clientY, moved: false, at: e.timeStamp, touch: e.pointerType !== 'mouse' };
			e.currentTarget.setPointerCapture(e.pointerId);
		},
		[open],
	);

	const onPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
		const d = drag.current;
		if (!d || !boxRef.current) return;
		const dx = e.clientX - d.x;
		const dy = e.clientY - d.y;
		if (d.scrollFrom != null) return window.scrollTo(0, d.scrollFrom - dy);
		if (!d.moved && Math.hypot(dx, dy) < DRAG_FROM) return;
		if (!d.moved && d.touch && e.timeStamp - d.at < HOLD_MS) {
			d.scrollFrom = window.scrollY;
			return;
		}
		d.moved = true;
		boxRef.current.style.translate = `${dx}px ${dy}px`;
	}, []);

	const onPointerUp = useCallback(() => {
		const d = drag.current;
		const box = boxRef.current;
		drag.current = null;
		if (d?.scrollFrom != null) justDragged.current = true;
		if (!d?.moved || !box) return;
		justDragged.current = true;
		const rect = box.getBoundingClientRect();
		const side = rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right';
		let y = clampY(rect.top, rect.height);
		// Tidak menumpuk tombol mengambang lain di sisi yang sama
		document.querySelectorAll<HTMLElement>('[data-float]').forEach((other) => {
			const o = other.getBoundingClientRect();
			if (other === box || !o.height || (o.left + o.width / 2 < window.innerWidth / 2 ? 'left' : 'right') !== side) return;
			if (y < o.bottom + GAP && y + rect.height + GAP > o.top) {
				const above = o.top - rect.height - GAP;
				y = clampY(above >= TOP ? above : o.bottom + GAP, rect.height);
			}
		});
		const middle = home === 'middle' && Math.abs(y + rect.height / 2 - window.innerHeight / 2) < window.innerHeight * MIDDLE;
		const next: Spot = { side, y: middle ? null : y / window.innerHeight };
		from.current = rect;
		setTop(middle ? null : y);
		setSpot(next);
		try {
			localStorage.setItem(key, JSON.stringify(next));
		} catch {
			/* penyimpanan ditolak: berlaku untuk kunjungan ini saja */
		}
	}, [key, home]);

	/** Melepas tombol setelah digeser bukan berarti menekannya. */
	const onClickCapture = useCallback((e: ReactMouseEvent<HTMLElement>) => {
		if (!justDragged.current) return;
		justDragged.current = false;
		e.preventDefault();
		e.stopPropagation();
	}, []);

	const side = spot?.side ?? 'right';
	const style: CSSProperties = {
		...(side === 'left' ? { left: GAP, right: 'auto' } : {}),
		...(top != null && !open ? { top, bottom: 'auto', transform: 'none', paddingBottom: 0 } : {}),
	};

	return {
		side,
		box: { ref: boxRef, style, 'data-float': '', 'data-side': side, 'data-open': open || undefined },
		handle: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClickCapture, style: { touchAction: 'none' } as CSSProperties },
	};
}
