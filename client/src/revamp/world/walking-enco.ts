import type { EncoMode } from '@shared/world';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { loadMove, mayMove } from './enco-figure';
import { POSE_IMAGE, type VisiblePose } from './poses';

export const WALK_FRAMES = Object.values(import.meta.glob<string>('./img/enco/walk*.webp', { eager: true, query: '?url', import: 'default' }));

/** Enco melangkah sesuai jarak geser. Saat berhenti ia melakukan `pose`, sesuai tempatnya. */
export function useWalkingEnco(ref: RefObject<HTMLImageElement>, pose: VisiblePose, mode: EncoMode) {
	const state = useRef({ last: 0, timer: 0, turn: 0, walking: false, seen: false, pose, mode });
	const step = useMemo(() => {
		const s = state.current;
		const rest = () => {
			const el = ref.current;
			if (!el) return;
			const turn = ++s.turn;
			s.walking = false;
			el.classList.remove('is-left');
			el.src = POSE_IMAGE[s.pose];
			if (s.mode === 'move' && s.seen && mayMove()) loadMove(s.pose).then((src) => turn === s.turn && ref.current && (ref.current.src = src), () => undefined);
		};
		const walk = (distance: number, left = distance < s.last) => {
			const el = ref.current;
			if (!el || Math.abs(distance - s.last) <= 1) return;
			s.turn++;
			s.walking = true;
			el.classList.toggle('is-left', left);
			el.src = WALK_FRAMES[((Math.floor(distance / 15) % 8) + 8) % 8];
			s.last = distance;
			window.clearTimeout(s.timer);
			s.timer = window.setTimeout(rest, 420);
		};
		return { walk, rest };
	}, [ref]);
	useEffect(() => {
		Object.assign(state.current, { pose, mode });
		if (!state.current.walking) step.rest();
	}, [pose, mode, step]);
	useEffect(() => {
		const s = state.current;
		for (const src of WALK_FRAMES) new Image().src = src;
		const watch = new IntersectionObserver(([entry]) => {
			s.seen = entry.isIntersecting;
			if (!s.walking) step.rest();
		});
		if (ref.current) watch.observe(ref.current);
		return () => {
			watch.disconnect();
			window.clearTimeout(s.timer);
			s.turn++;
		};
	}, [ref, step]);
	return step.walk;
}
