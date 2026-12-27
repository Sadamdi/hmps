import { cn } from '@/lib/utils';
import type { EncoMode } from '@shared/world';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useSeason, type Season } from '../season';
import { encoArt, type EncoArt } from './enco-art';
import type { FigurePose } from './poses';
import './enco-figure.css';

/** Pengunjung tidak meminta gerak dikurangi dan tidak sedang menghemat kuota. */
export function mayMove() {
	const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
	return !matchMedia('(prefers-reduced-motion: reduce)').matches && !link?.saveData && !/2g/.test(link?.effectiveType ?? '');
}

const pageLoaded = () => (document.readyState === 'complete' ? Promise.resolve() : new Promise<void>((done) => window.addEventListener('load', () => done(), { once: true })));

/** Unduh gambar bergeraknya setelah halaman selesai dimuat; gagal berarti tetap memakai gambar diam. */
export async function loadMove(src: string) {
	await pageLoaded();
	const image = new Image();
	image.src = src;
	await image.decode();
	return image.src;
}

/* ---------- Ditekan ---------- */

const TRICKS: FigurePose[] = ['cheer', 'dance', 'trophy', 'photo', 'selfie', 'announce', 'flag', 'salute', 'drink', 'wave', 'balloon', 'iceCream', 'guitar', 'lounge', 'whistle', 'lean'];
/** Gerak selingan yang tenang, dilakukan sendiri tanpa ditekan */
const IDLE_TRICKS: FigurePose[] = ['drink', 'read', 'balloon', 'iceCream', 'guitar', 'lounge', 'whistle', 'lean', 'photo', 'dance', 'wave', 'think'];
const CALM_TRICKS: FigurePose[] = ['wave', 'salute', 'read'];
const TRICK_MS = 3600;
const COLORS = ['#1599f3', '#f5a623', '#e5372b', '#35a853', '#8e3aa0'];

/** Letupan kecil di atas Enco: angka 0 dan 1, atau kertas warna saat ada tema. */
export function burst(x: number, y: number, season: Season | null) {
	if (season?.def.calm || !mayMove()) return;
	const box = document.createElement('div');
	box.className = 'enco-burst';
	box.setAttribute('aria-hidden', 'true');
	box.style.left = `${x}px`;
	box.style.top = `${y}px`;
	for (let i = 0; i < 12; i++) {
		const bit = document.createElement('i');
		if (season) bit.className = 'is-paper';
		else bit.textContent = String(i % 2);
		bit.style.setProperty('--c', COLORS[i % COLORS.length]);
		box.append(bit);
		const angle = Math.PI * (1.1 + (0.8 * (i + Math.random() * 0.6)) / 12);
		const far = 46 + Math.random() * 44;
		const [dx, dy, spin] = [Math.cos(angle) * far, Math.sin(angle) * far, Math.random() * 300 - 150];
		bit.animate(
			[
				{ transform: 'translate(-50%, -50%) scale(0.6)', opacity: 1 },
				{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${spin}deg)`, opacity: 1, offset: 0.5, easing: 'cubic-bezier(0.5, 0, 0.75, 0.6)' },
				{ transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + 90}px)) rotate(${spin * 2}deg)`, opacity: 0 },
			],
			{ duration: 950 + Math.random() * 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' },
		);
	}
	document.body.append(box);
	window.setTimeout(() => box.remove(), 1400);
}

/** Lompatan kecil. Ditambahkan ke transform yang sudah ada, jadi letak dan arah hadapnya tidak berubah. */
export function hop(el: Element) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	el.animate(
		[{ transform: 'none' }, { transform: 'scale(1.06, 0.92)', offset: 0.14 }, { transform: 'translateY(-20%) scale(0.98, 1.03)', offset: 0.46, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, { transform: 'scale(1.05, 0.94)', offset: 0.82 }, { transform: 'none' }],
		{ duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', composite: 'add' },
	);
}

/* ---------- Selingan ---------- */

const IDLE_MS = 6500;
const idlers = new Set<() => void>();
let idleTimer = 0;
/** Satu Enco yang sedang terlihat berganti gerak tiap beberapa detik. Bergiliran, supaya halaman dengan banyak Enco tidak riuh dan tidak mengunduh banyak sekaligus. */
function joinIdle(play: () => void) {
	const next = () => {
		idleTimer = window.setTimeout(() => {
			if (!document.hidden) Array.from(idlers)[Math.floor(Math.random() * idlers.size)]?.();
			next();
		}, IDLE_MS + Math.random() * 5000);
	};
	idlers.add(play);
	if (idlers.size === 1) next();
	return () => {
		idlers.delete(play);
		if (!idlers.size) window.clearTimeout(idleTimer);
	};
}

/** Lompat, letupan, lalu gerak lain selama beberapa detik. `show` null berarti kembali ke gerak semula. `quiet` hanya mengganti geraknya. */
export function useTrick(season: Season | null, base: FigurePose, animated: boolean, show: (art: EncoArt | null) => void) {
	const state = useRef({ turn: 0, timer: 0, last: base });
	const latest = useRef({ season, base, animated, show });
	latest.current = { season, base, animated, show };
	useEffect(() => {
		const s = state.current;
		return () => {
			s.turn++;
			window.clearTimeout(s.timer);
		};
	}, []);
	return useMemo(
		() => (el: Element, quiet = false) => {
			const s = state.current;
			const { season: now, base: pose, animated: may } = latest.current;
			const box = el.getBoundingClientRect();
			if (!quiet) {
				hop(el);
				burst(box.left + box.width / 2, box.top + box.height * 0.2, now);
			}
			if (!may || !mayMove()) return;
			const hat = now?.hat ?? '';
			const usual = encoArt(pose, hat).move;
			const all = now?.def.calm ? CALM_TRICKS : quiet ? IDLE_TRICKS : TRICKS;
			const fresh = all.filter((t) => t !== s.last && encoArt(t, hat).move !== usual);
			const next = fresh[Math.floor(Math.random() * fresh.length)];
			if (!next) return;
			s.last = next;
			const art = encoArt(next, hat);
			const turn = ++s.turn;
			loadMove(art.move).then(
				() => {
					if (turn !== s.turn) return;
					latest.current.show(art);
					window.clearTimeout(s.timer);
					s.timer = window.setTimeout(() => latest.current.show(null), quiet ? TRICK_MS * 1.5 : TRICK_MS);
				},
				() => undefined,
			);
		},
		[],
	);
}

/* ---------- Gambarnya ---------- */

interface FigureProps {
	pose: FigurePose;
	mode?: EncoMode;
	className?: string;
	/** Terlihat sejak halaman dibuka */
	eager?: boolean;
	style?: CSSProperties;
	/** Dipanggil saat Enco ditekan, di samping reaksinya */
	onTap?: () => void;
}

/** Enco tanpa tema musiman dan tanpa data situs, supaya halaman galat tetap bisa memakainya. */
export function EncoImage({ pose, mode = 'move', className, eager, style, onTap, season = null }: FigureProps & { season?: Season | null }) {
	const box = useRef<HTMLImageElement>(null);
	const hat = season?.hat ?? '';
	const base = useMemo(() => encoArt(pose, hat), [pose, hat]);
	const [trick, setTrick] = useState<EncoArt | null>(null);
	const [moving, setMoving] = useState('');
	const art = trick ?? base;
	const react = useTrick(season, pose, mode === 'move', setTrick);
	useEffect(() => setTrick(null), [base]);
	useEffect(() => {
		const el = box.current;
		if (!el || mode !== 'move' || !mayMove()) return setMoving('');
		let seen = false;
		let leave: (() => void) | undefined;
		const watch = new IntersectionObserver(([entry]) => {
			seen = entry.isIntersecting;
			leave?.();
			leave = seen ? joinIdle(() => react(el, true)) : undefined;
			if (!seen) return setMoving('');
			loadMove(art.move).then(() => seen && setMoving(art.move), () => undefined);
		});
		watch.observe(el);
		return () => {
			seen = false;
			leave?.();
			watch.disconnect();
		};
	}, [art, mode, react]);
	if (mode === 'off') return null;
	return (
		<img
			ref={box}
			// Gerak saat ditekan sudah diunduh sebelum ditampilkan, jadi langsung memakai gambar bergeraknya
			src={moving === art.move || trick ? art.move : art.still}
			alt=""
			height={440}
			loading={eager ? undefined : 'lazy'}
			decoding="async"
			draggable={false}
			onClick={(e) => {
				react(e.currentTarget);
				onTap?.();
			}}
			className={cn('enco-figure', className)}
			style={art.scale === 1 ? style : { ...style, scale: String(art.scale) }}
		/>
	);
}

/** Enco di dalam ilustrasi. Bergerak hanya selama terlihat di layar, memakai topi saat ada tema, dan bereaksi saat ditekan. */
export function EncoFigure(props: FigureProps) {
	return <EncoImage {...props} season={useSeason()} />;
}
