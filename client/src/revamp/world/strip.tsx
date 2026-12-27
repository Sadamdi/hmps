import { cn } from '@/lib/utils';
import type { Place } from '@shared/world';
import { SeasonTile } from './season-art';

const FILES = import.meta.glob<string>('./img/strip/*.webp', { eager: true, query: '?url', import: 'default' });

/** Potongan kampus kecil (368 x 306) untuk kepala halaman dan pilihan di dashboard. */
export const stripImage = (place: Place, night: boolean) => FILES[`./img/strip/${place}-${night ? 'night' : 'day'}.webp`];

/** Deretan potongan kampus dengan hiasan musimnya. Tepi semua potongan sama, jadi urutannya bebas. */
export function Strip({ places, night, className }: { places: Place[]; night: boolean; className?: string }) {
	return (
		<div aria-hidden="true" className={cn('w-strip', className)}>
			{places.map((place, i) => (
				<span key={i}>
					<img src={stripImage(place, night)} width={368} height={306} alt="" decoding="async" draggable={false} />
					<SeasonTile index={i} night={night} small />
				</span>
			))}
		</div>
	);
}
