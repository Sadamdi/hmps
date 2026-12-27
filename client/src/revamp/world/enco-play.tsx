import { cn } from '@/lib/utils';
import type { EncoMode } from '@shared/world';
import { Gamepad2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useSeason } from '../season';
import { EncoFigure } from './enco-figure';
import type { VisiblePose } from './poses';

const Game = lazy(() => import('./enco-game'));
const HINT_KEY = 'hmps-enco-main';
const INVITE_MS = 7000;

/** Enco di kepala halaman: ditekan ia bereaksi dan mengajak main tangkap di pemandangannya sendiri. */
export function PlayableEnco({ pose, mode, onPlay, playing }: { pose: VisiblePose; mode: EncoMode; playing: boolean; onPlay: (playing: boolean) => void }) {
	const season = useSeason();
	const [invite, setInvite] = useState(false);
	const timer = useRef(0);
	const button = useRef<HTMLButtonElement>(null);
	const calm = !!season?.def.calm;
	const ask = () => {
		setInvite(true);
		window.clearTimeout(timer.current);
		timer.current = window.setTimeout(() => setInvite(false), INVITE_MS);
	};
	useEffect(() => {
		// Pengunjung baru diberi tahu sekali saja
		const hint = window.setTimeout(() => {
			try {
				if (calm || mode === 'off' || localStorage.getItem(HINT_KEY)) return;
				localStorage.setItem(HINT_KEY, '1');
			} catch {
				return;
			}
			ask();
		}, 3500);
		return () => {
			window.clearTimeout(hint);
			window.clearTimeout(timer.current);
		};
	}, [calm, mode]);
	if (mode === 'off') return null;
	// Hari khidmat: ia tetap menyapa saat ditekan, tanpa permainan
	if (calm) return <EncoFigure pose={pose} mode={mode} eager className="w-banner-enco" />;
	if (playing)
		return (
			<Suspense fallback={null}>
				<Game
					season={season}
					onClose={() => {
						onPlay(false);
						requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
					}}
				/>
			</Suspense>
		);
	return (
		<div className="w-banner-play">
			<EncoFigure pose={pose} mode={mode} eager onTap={ask} className="w-banner-enco" />
			<button
				ref={button}
				type="button"
				aria-label="Main tangkap bareng Enco"
				className={cn('w-play-invite ui-press', invite && 'is-shown')}
				onClick={() => {
					window.clearTimeout(timer.current);
					setInvite(false);
					onPlay(true);
				}}>
				<Gamepad2 aria-hidden />
				Main yuk
			</button>
		</div>
	);
}
