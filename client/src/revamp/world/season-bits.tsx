import { cn } from '@/lib/utils';
import type { SeasonBits as Kind } from '@shared/seasons';
import { useEffect, useRef } from 'react';
import type { Season } from '../season';
import { mayMove } from './enco-figure';
import { useSky } from './sky';

const TAU = Math.PI * 2;
const PARTY = ['#e5372b', '#f5a623', '#1599f3', '#35a853', '#8e3aa0', '#ef7f3a'];

type Draw = (g: CanvasRenderingContext2D, r: number, color: string) => void;
interface Style {
	colors: string[];
	/** Jari-jari terkecil dan terbesar */
	size: [number, number];
	/** Piksel per detik; negatif = naik */
	speed: [number, number];
	/** Berputar atau hanya bergoyang */
	spin: number;
	/** Seberapa penuh, 1 = biasa */
	amount: number;
	twinkle?: true;
	draw: Draw;
}

const ellipse = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, turn = 0) => {
	g.beginPath();
	g.ellipse(x, y, rx, ry, turn, 0, TAU);
	g.fill();
};
const star: Draw = (g, r, c) => {
	g.fillStyle = c;
	g.beginPath();
	for (let i = 0; i < 10; i++) g.lineTo(Math.sin((Math.PI * i) / 5) * r * (i % 2 ? 0.45 : 1), -Math.cos((Math.PI * i) / 5) * r * (i % 2 ? 0.45 : 1));
	g.fill();
};
const glow: Draw = (g, r, c) => {
	const light = g.createRadialGradient(0, 0, 0, 0, 0, r);
	light.addColorStop(0, '#fff');
	light.addColorStop(0.25, c);
	light.addColorStop(1, `${c}00`);
	g.fillStyle = light;
	ellipse(g, 0, 0, r, r);
};
const flower: Draw = (g, r, c) => {
	g.fillStyle = c;
	for (let i = 0; i < 5; i++) ellipse(g, Math.cos((TAU * i) / 5) * r * 0.5, Math.sin((TAU * i) / 5) * r * 0.5, r * 0.46, r * 0.34, (TAU * i) / 5);
	g.fillStyle = '#f5c542';
	ellipse(g, 0, 0, r * 0.24, r * 0.24);
};
const text = (words: string[]): Draw => (g, r, c) => {
	g.fillStyle = c;
	g.font = `800 ${r * 2}px Figtree, system-ui, sans-serif`;
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillText(words[Math.floor(Math.random() * words.length)], 0, 0);
};

const STYLES: Record<Kind, Style> = {
	confetti: { colors: PARTY, size: [4, 7], speed: [34, 70], spin: 3, amount: 1, draw: (g, r, c) => { g.fillStyle = c; g.fillRect(-r * 0.6, -r, r * 1.2, r * 2); } },
	snow: { colors: ['#ffffff'], size: [1.6, 4.6], speed: [18, 46], spin: 0, amount: 1.5, draw: (g, r, c) => { g.fillStyle = c; g.strokeStyle = '#9db9d6'; g.lineWidth = 0.6; ellipse(g, 0, 0, r, r); g.stroke(); } },
	petal: { colors: ['#f08fb4', '#f7b7ce', '#d6336c'], size: [5, 8], speed: [20, 42], spin: 1.2, amount: 0.8, draw: (g, r, c) => { g.fillStyle = c; ellipse(g, 0, 0, r, r * 0.55); } },
	jasmine: { colors: ['#fffdf4'], size: [6, 9], speed: [18, 36], spin: 0.8, amount: 0.6, draw: flower },
	spark: { colors: ['#ffb84d', '#ffd36b'], size: [6, 13], speed: [-34, -14], spin: 0, amount: 0.7, twinkle: true, draw: glow },
	star: { colors: ['#ffd24d', '#ffe9a8'], size: [3.5, 7.5], speed: [5, 12], spin: 0.3, amount: 0.7, twinkle: true, draw: star },
	code: { colors: ['#1d6fd1', '#1599f3', '#f5a623'], size: [7, 10], speed: [30, 62], spin: 0, amount: 0.9, draw: text(['0', '1', '0', '1', '{', '}', ';']) },
	leaf: { colors: ['#4c9e45', '#86bf4b', '#c9a227'], size: [6, 9], speed: [20, 40], spin: 1.4, amount: 0.7, draw: (g, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * 0.9, 0, 0, r); g.quadraticCurveTo(-r * 0.9, 0, 0, -r); g.fill(); } },
	heart: { colors: ['#d6336c', '#f08fb4', '#e5372b'], size: [6, 10], speed: [-34, -16], spin: 0, amount: 0.7, draw: (g, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, r * 0.9); g.bezierCurveTo(-r * 1.7, -r * 0.2, -r * 0.8, -r * 1.3, 0, -r * 0.4); g.bezierCurveTo(r * 0.8, -r * 1.3, r * 1.7, -r * 0.2, 0, r * 0.9); g.fill(); } },
	balloon: { colors: PARTY, size: [9, 14], speed: [-32, -16], spin: 0, amount: 0.45, draw: (g, r, c) => { g.strokeStyle = '#33415588'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, r * 0.6); g.lineTo(0, r * 1.7); g.stroke(); g.fillStyle = c; ellipse(g, 0, -r * 0.35, r * 0.78, r); g.fillStyle = '#ffffff66'; ellipse(g, -r * 0.26, -r * 0.75, r * 0.14, r * 0.28, 0.4); } },
	ketupat: { colors: ['#c8d65b', '#b5c748'], size: [9, 13], speed: [20, 36], spin: 0.5, amount: 0.45, draw: (g, r, c) => { g.save(); g.rotate(Math.PI / 4); const u = r * 0.46; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { g.fillStyle = (i + k) % 2 ? '#8fae3a' : c; g.fillRect((i - 1.5) * u, (k - 1.5) * u, u, u); } g.restore(); g.strokeStyle = '#8fae3a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-2, r * 0.9); g.lineTo(-4, r * 1.5); g.moveTo(2, r * 0.9); g.lineTo(4, r * 1.5); g.stroke(); } },
	note: { colors: ['#8e3aa0', '#ef7f3a', '#1599f3'], size: [8, 12], speed: [-30, -14], spin: 0, amount: 0.6, draw: text(['♪', '♫']) },
	flag: { colors: ['#d3302a'], size: [6, 9], speed: [28, 54], spin: 1.6, amount: 0.8, draw: (g, r) => { g.fillStyle = '#d3302a'; g.fillRect(-r, -r * 0.7, r * 2, r * 0.7); g.fillStyle = '#ffffff'; g.fillRect(-r, 0, r * 2, r * 0.7); } },
	paper: { colors: ['#fffdf6', '#eaf2fb'], size: [7, 10], speed: [20, 38], spin: 0.9, amount: 0.5, draw: (g, r, c) => { g.fillStyle = c; g.strokeStyle = '#8aa0bd'; g.lineWidth = 1; g.fillRect(-r * 0.75, -r, r * 1.5, r * 2); g.strokeRect(-r * 0.75, -r, r * 1.5, r * 2); g.beginPath(); for (const y of [-0.5, 0, 0.5]) { g.moveTo(-r * 0.45, y * r); g.lineTo(r * 0.45, y * r); } g.stroke(); } },
};

interface Bit { x: number; y: number; r: number; v: number; phase: number; sway: number; image: HTMLCanvasElement }
interface Rocket { x: number; y: number; born: number; color: string; dots: [number, number][] }

/** Gambar tiap bentuk dibuat sekali, lalu ditempel berkali-kali. */
function stamps(style: Style, scale: number): HTMLCanvasElement[] {
	return Array.from({ length: Math.max(5, style.colors.length) }, (_, i) => {
		const c = document.createElement('canvas');
		const r = style.size[1];
		c.width = c.height = Math.ceil(r * 4 * scale);
		const g = c.getContext('2d')!;
		g.setTransform(scale, 0, 0, scale, c.width / 2, c.height / 2);
		style.draw(g, r, style.colors[i % style.colors.length]);
		return c;
	});
}

export default function SeasonBits({ season, className }: { season: Season; className?: string }) {
	const ref = useRef<HTMLCanvasElement>(null);
	const { time } = useSky();
	const { bits: kind, fireworks } = season;
	const night = time === 'night' || time === 'evening';
	useEffect(() => {
		const canvas = ref.current;
		const g = canvas?.getContext('2d');
		if (!canvas || !g || !mayMove()) return;
		const style = kind ? STYLES[kind] : null;
		const phone = innerWidth < 768;
		const scale = Math.min(devicePixelRatio || 1, 2);
		const images = style ? stamps(style, scale) : [];
		const show = fireworks && night;
		let [w, h, frame, last, nextRocket, seen] = [0, 0, 0, 0, 0, false];
		let list: Bit[] = [];
		const rockets: Rocket[] = [];
		const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);
		const size = () => {
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = w * scale;
			canvas.height = h * scale;
			const count = style ? Math.round(Math.min(phone ? 22 : 46, ((w * h) / 9000) * style.amount)) : 0;
			list = Array.from({ length: count }, () => ({ x: Math.random() * w, y: Math.random() * h, r: between(style!.size), v: between(style!.speed), phase: Math.random() * TAU, sway: 6 + Math.random() * 14, image: images[Math.floor(Math.random() * images.length)] }));
		};
		const draw = (now: number) => {
			frame = requestAnimationFrame(draw);
			// Tiga puluh gambar per detik sudah halus untuk gerak selambat ini
			if (now - last < 30) return;
			const dt = Math.min(0.06, (now - last) / 1000);
			last = now;
			const t = now / 1000;
			g.setTransform(scale, 0, 0, scale, 0, 0);
			g.clearRect(0, 0, w, h);
			if (show) {
				if (now > nextRocket && rockets.length < 3) {
					nextRocket = now + 900 + Math.random() * 1500;
					const count = phone ? 20 : 30;
					rockets.push({ x: w * (0.12 + Math.random() * 0.76), y: h * (0.1 + Math.random() * 0.3), born: now, color: PARTY[Math.floor(Math.random() * PARTY.length)], dots: Array.from({ length: count }, (_, i) => [(TAU * i) / count, 34 + Math.random() * 34] as [number, number]) });
				}
				for (let i = rockets.length - 1; i >= 0; i--) {
					const k = rockets[i];
					const age = (now - k.born) / 1500;
					if (age >= 1) {
						rockets.splice(i, 1);
						continue;
					}
					const out = 1 - (1 - age) ** 3;
					g.globalAlpha = 1 - age ** 2;
					g.strokeStyle = k.color;
					g.lineWidth = 2;
					g.lineCap = 'round';
					g.beginPath();
					for (const [a, far] of k.dots) {
						const [x, y] = [k.x + Math.cos(a) * far * out, k.y + Math.sin(a) * far * out + 26 * age * age];
						g.moveTo(x, y);
						const tail = Math.min(10, far * out * 0.45) * (1 - age);
						g.lineTo(x - Math.cos(a) * tail, y - Math.sin(a) * tail);
					}
					g.stroke();
				}
				g.globalAlpha = 1;
			}
			if (!style) return;
			for (const b of list) {
				b.y += b.v * dt;
				const edge = style.size[1] * 2;
				if (b.v > 0 && b.y > h + edge) [b.y, b.x] = [-edge, Math.random() * w];
				if (b.v < 0 && b.y < -edge) [b.y, b.x] = [h + edge, Math.random() * w];
				const x = b.x + Math.sin(t * 0.8 + b.phase) * b.sway;
				const k = (b.r / style.size[1]) * scale;
				const a = style.spin ? t * style.spin * (b.phase > Math.PI ? 1 : -1) + b.phase : Math.sin(t + b.phase) * 0.15;
				g.globalAlpha = style.twinkle ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.1 + b.phase)) : 1;
				// Lembaran tipis tampak berbalik saat jatuh
				const flat = style.spin > 1 ? 0.35 + 0.65 * Math.abs(Math.cos(t * 1.7 + b.phase)) : 1;
				g.setTransform(Math.cos(a) * k, Math.sin(a) * k, -Math.sin(a) * k * flat, Math.cos(a) * k * flat, x * scale, b.y * scale);
				g.drawImage(b.image, -b.image.width / 2 / scale, -b.image.height / 2 / scale, b.image.width / scale, b.image.height / scale);
			}
			g.globalAlpha = 1;
		};
		const run = () => {
			cancelAnimationFrame(frame);
			if (!seen || document.hidden) return;
			last = performance.now();
			frame = requestAnimationFrame(draw);
		};
		const sizes = new ResizeObserver(size);
		sizes.observe(canvas);
		const watch = new IntersectionObserver(([entry]) => {
			seen = entry.isIntersecting;
			run();
		});
		watch.observe(canvas);
		document.addEventListener('visibilitychange', run);
		return () => {
			cancelAnimationFrame(frame);
			sizes.disconnect();
			watch.disconnect();
			document.removeEventListener('visibilitychange', run);
		};
	}, [kind, fireworks, night]);
	return <canvas ref={ref} aria-hidden="true" className={cn('w-bits', className)} />;
}
