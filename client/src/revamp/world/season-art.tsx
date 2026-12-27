import { cn } from '@/lib/utils';
import { sceneImage } from '@shared/seasons';
import { lazy, Suspense } from 'react';
import { useSeason } from '../season';
import './season.css';

const Canvas = lazy(() => import('./season-bits'));

/** Hiasan di atas satu petak kampus. Kameranya sama dengan gambar petaknya, jadi cukup ditumpuk. */
export function SeasonTile({ index, night, small, className }: { index: number; night: boolean; small?: boolean; className?: string }) {
	const season = useSeason();
	const src = season && sceneImage(season.def, index + season.turn, night, small);
	return src ? <img src={src} alt="" width={small ? 368 : 735} height={small ? 306 : 612} loading={small ? undefined : 'lazy'} decoding="async" draggable={false} className={cn('w-season w-graded', className)} /> : null;
}

/** Butiran dan kembang api di langit ilustrasi, di belakang bangunan dan tulisan. */
export function SeasonSky({ className }: { className?: string }) {
	const season = useSeason();
	if (!season || (!season.bits && !season.fireworks)) return null;
	return (
		<Suspense fallback={null}>
			<Canvas season={season} className={className} />
		</Suspense>
	);
}
