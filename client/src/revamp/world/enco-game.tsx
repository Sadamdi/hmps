import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Season } from '../season';
import { encoArt, encoWalk } from './enco-art';
import { burst } from './enco-figure';

const SECONDS = 25;
const BEST_KEY = 'hmps-enco-rekor';
const readBest = () => {
	try {
		return Number(localStorage.getItem(BEST_KEY)) || 0;
	} catch {
		return 0;
	}
};

type Item = { x: number; y: number; v: number; kind: 'good' | 'gold' | 'bug'; char: string; spin: number };
/** Benda yang ditangkap mengikuti temanya; di hari biasa angka 0 dan 1. */
const CATCH: Record<string, string[]> = {
	tahunbaru: ['🎉', '🎊', '🎁'], imlek: ['🏮', '🧧', '🍊'], lebaran: ['🍪', '🧆', '🎁'], merdeka: ['🎈', '🍘', '🚲'], natal: ['🎁', '⭐', '🍪'], ultah: ['🎂', '🎁', '🎈'],
	maba: ['📚', '🎒', '📝'], liburan: ['🏖️', '🍉', '⚽'], wisuda: ['🎓', '💐', '📜'], buku: ['📕', '📗', '📘'], ibu: ['💐', '❤️', '🌷'], bumi: ['🌱', '🍃', '♻️'], kode: ['0', '1', '{ }'],
	musik: ['🎵', '🎸', '🥁'], film: ['🍿', '🎬', '🎟️'], olahraga: ['⚽', '🏀', '🏸'], anak: ['🪁', '🍭', '🎈'], guru: ['🍎', '📚', '✏️'], didik: ['✏️', '📚', '🎓'], batik: ['🧵', '👕', '🌸'],
	kartini: ['📚', '🌼', '✉️'], buruh: ['🔧', '⛑️', '🔩'], paskah: ['🥚', '🌷', '🐣'], labu: ['🎃', '🍬', '🍭'], pancasila: ['⭐', '🌾', '🌳'], pemuda: ['📣', '📖', '✊'], santri: ['📖', '🌙', '🕌'],
};

/** Main tangkap: geser Enco dengan tetikus, jari, atau tombol panah. Menangkap benda menambah poin, menangkap bug menguranginya. */
export default function EncoGame({ season, onClose }: { season: Season | null; onClose: () => void }) {
	const field = useRef<HTMLDivElement>(null);
	const canvas = useRef<HTMLCanvasElement>(null);
	const enco = useRef<HTMLImageElement>(null);
	const again = useRef<HTMLButtonElement>(null);
	const [round, setRound] = useState(0);
	const [score, setScore] = useState(0);
	const [left, setLeft] = useState(SECONDS);
	const [best, setBest] = useState(readBest);
	const [record, setRecord] = useState(false);
	const over = left <= 0;
	const hat = season?.hat ?? '';

	useEffect(() => {
		const box = field.current;
		const g = canvas.current?.getContext('2d');
		const el = enco.current;
		if (!box || !g || !canvas.current || !el) return;
		const legs = encoWalk(hat);
		const idle = encoArt('wave', hat);
		const joy = encoArt('cheer', hat);
		for (const src of [...legs.frames, joy.still]) new Image().src = src;
		const chars = (season && CATCH[season.def.scene]) || ['0', '1'];
		const scale = Math.min(devicePixelRatio || 1, 2);
		const keys = new Set<string>();
		let [w, h] = [0, 0];
		const size = () => {
			w = box.clientWidth;
			h = box.clientHeight;
			canvas.current!.width = w * scale;
			canvas.current!.height = h * scale;
		};
		size();
		const sizes = new ResizeObserver(size);
		sizes.observe(box);
		box.focus({ preventScroll: true });

		const items: Item[] = [];
		const start = performance.now();
		let [x, goal, stride, points, frame, last, next, happy, shown, src] = [w * 0.72, w * 0.72, 0, 0, 0, start, start + 300, 0, SECONDS, ''];
		const put = (url: string, big: number, flip: boolean) => {
			if (src !== url) el.src = src = url;
			el.style.transform = `translateX(${x}px) translateX(-50%) scale(${flip ? -big : big}, ${big})`;
		};
		const draw = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			const played = (now - start) / 1000;
			const remain = Math.max(0, Math.ceil(SECONDS - played));
			if (remain !== shown) setLeft((shown = remain));
			const tall = el.offsetHeight;
			const reach = tall * 0.42;
			const way = (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0);
			if (way) goal = x + way * 60;
			goal = Math.min(w - reach * 0.6, Math.max(reach * 0.6, goal));
			const gap = goal - x;
			const pace = Math.min(Math.abs(gap) * 9, Math.max(420, w * 0.75)) * Math.sign(gap);
			const moved = Math.abs(gap) < 1 ? 0 : pace * dt;
			x += moved;
			stride += Math.abs(moved);
			if (now < happy && Math.abs(gap) < 8) put(joy.still, joy.scale, false);
			else if (Math.abs(gap) > 4) put(legs.frames[Math.floor(stride / (tall * 0.15)) % 8], legs.scale * 0.97, gap < 0);
			else put(idle.still, idle.scale, false);

			if (now > next && remain > 1) {
				// Makin lama makin rapat dan cepat
				next = now + Math.max(300, 780 - played * 18) * (0.7 + Math.random() * 0.6);
				const luck = Math.random();
				const kind = luck < 0.08 ? 'gold' : luck < 0.24 ? 'bug' : 'good';
				items.push({ x: 24 + Math.random() * (w - 48), y: -20, v: h * (0.42 + played * 0.012 + Math.random() * 0.16), kind, char: kind === 'gold' ? '⭐' : kind === 'bug' ? '🐞' : chars[Math.floor(Math.random() * chars.length)], spin: Math.random() * 6 });
			}
			g.setTransform(scale, 0, 0, scale, 0, 0);
			g.clearRect(0, 0, w, h);
			g.textAlign = 'center';
			g.textBaseline = 'middle';
			g.lineJoin = 'round';
			for (let i = items.length - 1; i >= 0; i--) {
				const it = items[i];
				it.y += it.v * dt;
				const top = h - tall;
				if (it.y > top - 6 && it.y < top + tall * 0.55 && Math.abs(it.x - x) < reach) {
					points = Math.max(0, points + (it.kind === 'gold' ? 3 : it.kind === 'bug' ? -2 : 1));
					setScore(points);
					if (it.kind !== 'bug') happy = now + 380;
					if (it.kind === 'gold') {
						const b = box.getBoundingClientRect();
						burst(b.left + it.x, b.top + it.y, season);
					}
					items.splice(i, 1);
					continue;
				}
				if (it.y > h + 24) {
					items.splice(i, 1);
					continue;
				}
				g.save();
				g.translate(it.x, it.y);
				g.rotate(Math.sin(now / 320 + it.spin) * 0.22);
				g.font = '800 27px Figtree, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", system-ui, sans-serif';
				if (/^[01{]/.test(it.char)) {
					g.lineWidth = 6;
					g.strokeStyle = '#ffffff';
					g.strokeText(it.char, 0, 0);
					g.fillStyle = it.char === '1' ? '#e8650a' : '#1259b8';
				} else g.fillStyle = '#14203c';
				g.fillText(it.char, 0, 0);
				g.restore();
			}
			if (remain > 0) {
				frame = requestAnimationFrame(draw);
				return;
			}
			g.clearRect(0, 0, w, h);
			put(points ? joy.move : idle.move, points ? joy.scale : idle.scale, false);
			const top = readBest();
			setRecord(points > top);
			if (points > top) {
				setBest(points);
				try {
					localStorage.setItem(BEST_KEY, String(points));
				} catch {
					/* penyimpanan ditolak: rekornya hanya untuk kali ini */
				}
			}
			requestAnimationFrame(() => again.current?.focus({ preventScroll: true }));
		};
		frame = requestAnimationFrame(draw);

		const aim = (e: PointerEvent) => {
			if (e.pointerType === 'mouse' || e.buttons || e.type === 'pointerdown') goal = e.clientX - box.getBoundingClientRect().left;
		};
		const down = (e: KeyboardEvent) => {
			if (!['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) return;
			e.preventDefault();
			keys.add(e.key);
		};
		const up = (e: KeyboardEvent) => {
			keys.delete(e.key);
			goal = x;
		};
		const drop = () => keys.clear();
		box.addEventListener('pointermove', aim);
		box.addEventListener('pointerdown', aim);
		box.addEventListener('keydown', down);
		box.addEventListener('keyup', up);
		box.addEventListener('blur', drop);
		return () => {
			cancelAnimationFrame(frame);
			sizes.disconnect();
			box.removeEventListener('pointermove', aim);
			box.removeEventListener('pointerdown', aim);
			box.removeEventListener('keydown', down);
			box.removeEventListener('keyup', up);
			box.removeEventListener('blur', drop);
		};
	}, [round, hat, season]);

	return (
		<div
			ref={field}
			tabIndex={-1}
			role="group"
			aria-label="Main tangkap. Geser Enco dengan tetikus, jari, atau tombol panah kiri dan kanan. Escape untuk selesai."
			className="w-game"
			onKeyDown={(e) => {
				if (e.key !== 'Escape') return;
				e.stopPropagation();
				onClose();
			}}>
			<canvas ref={canvas} aria-hidden="true" />
			<img ref={enco} src={encoArt('wave', hat).still} alt="" draggable={false} className="w-game-enco" />
			<p className="w-game-score">
				<b>{score}</b> poin<span>{left} detik</span>
			</p>
			<button type="button" className="w-game-close" aria-label="Selesai main" onClick={onClose}><X aria-hidden /></button>
			{over ? (
				<div className="w-game-end">
					<p role="status">
						{record ? `Rekor baru: ${score} poin!` : `Dapat ${score} poin`}
						<small>{record ? 'Enco bangga padamu.' : `Rekormu ${best} poin`}</small>
					</p>
					<button
						ref={again}
						type="button"
						className="ui-press"
						onClick={() => {
							setScore(0);
							setLeft(SECONDS);
							setRound((n) => n + 1);
						}}>
						Main lagi
					</button>
				</div>
			) : round || left < SECONDS - 3 ? null : <p className="w-game-hint">Geser ke kiri dan kanan. Awas bug!</p>}
		</div>
	);
}
