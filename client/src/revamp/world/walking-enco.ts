import type { EncoMode } from '@shared/world';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useSeason } from '../season';
import { encoArt, encoWalk, type EncoArt } from './enco-art';
import { loadMove, mayMove, useTrick } from './enco-figure';
import type { VisiblePose } from './poses';

/** Enco melangkah sesuai jarak geser. Saat berhenti ia melakukan `pose`, sesuai tempatnya. Ditekan, ia bereaksi. */
export function useWalkingEnco(ref: RefObject<HTMLImageElement>, pose: VisiblePose, mode: EncoMode) {
	const season = useSeason();
	const hat = season?.hat ?? '';
	const [trick, setTrick] = useState<EncoArt | null>(null);
	const base = useMemo(() => encoArt(pose, hat), [pose, hat]);
	const legs = useMemo(() => encoWalk(hat), [hat]);
	const art = trick ?? base;
	const state = useRef({ last: 0, timer: 0, turn: 0, walking: false, seen: false, art, legs, mode });
	const react = useTrick(season, pose, mode === 'move', setTrick);
	const step = useMemo(() => {
		const s = state.current;
		const rest = () => {
			const el = ref.current;
			if (!el) return;
			const turn = ++s.turn;
			const now = s.art;
			s.walking = false;
			el.classList.remove('is-left');
			el.style.scale = String(now.scale);
			el.src = now.still;
			if (s.mode === 'move' && s.seen && mayMove()) loadMove(now.move).then((src) => turn === s.turn && ref.current && (ref.current.src = src), () => undefined);
		};
		const walk = (distance: number, left = distance < s.last) => {
			const el = ref.current;
			if (!el || Math.abs(distance - s.last) <= 1) return;
			s.turn++;
			s.walking = true;
			el.classList.toggle('is-left', left);
			el.style.scale = String(s.legs.scale);
			el.src = s.legs.frames[((Math.floor(distance / 15) % 8) + 8) % 8];
			s.last = distance;
			window.clearTimeout(s.timer);
			s.timer = window.setTimeout(rest, 420);
		};
		return { walk, rest };
	}, [ref]);
	useEffect(() => setTrick(null), [base]);
	useEffect(() => {
		Object.assign(state.current, { art, legs, mode });
		if (!state.current.walking) step.rest();
	}, [art, legs, mode, step]);
	useEffect(() => {
		for (const src of legs.frames) new Image().src = src;
	}, [legs]);
	useEffect(() => {
		const s = state.current;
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
	return { step: step.walk, react };
}
