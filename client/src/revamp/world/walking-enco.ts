import { useEffect, useMemo, useRef, type RefObject } from 'react';
import hello from './img/enco/hello.webp';

export { hello as helloImage };

export const WALK_FRAMES = Object.values(import.meta.glob<string>('./img/enco/walk*.webp', { eager: true, query: '?url', import: 'default' }));

/** Enco melangkah sesuai jarak geser, lalu berdiri dan menyapa saat berhenti. */
export function useWalkingEnco(ref: RefObject<HTMLImageElement>) {
	const last = useRef(0);
	const timer = useRef(0);
	useEffect(() => {
		for (const src of WALK_FRAMES) new Image().src = src;
		return () => window.clearTimeout(timer.current);
	}, []);
	return useMemo(() => {
		const step = (distance: number, left = distance < last.current) => {
			const el = ref.current;
			if (!el) return;
			if (Math.abs(distance - last.current) > 1) {
				el.classList.toggle('is-left', left);
				el.src = WALK_FRAMES[((Math.floor(distance / 15) % 8) + 8) % 8];
				last.current = distance;
			}
			window.clearTimeout(timer.current);
			timer.current = window.setTimeout(() => {
				el.classList.remove('is-left');
				el.src = hello;
			}, 420);
		};
		step.still = hello;
		return step;
	}, [ref]);
}
