import { cn } from '@/lib/utils';
import type { Place } from '@shared/world';

const FILES = import.meta.glob<string>('./img/strip/*.webp', { eager: true, query: '?url', import: 'default' });

/** Potongan kampus kecil (368 x 306) untuk kepala halaman dan pilihan di dashboard. */
export const stripImage = (place: Place, night: boolean) => FILES[`./img/strip/${place}-${night ? 'night' : 'day'}.webp`];

/** Deretan potongan kampus. Tepi semua potongan sama, jadi urutannya bebas. */
export function Strip({ places, night, className }: { places: Place[]; night: boolean; className?: string }) {
	return (
		<div aria-hidden="true" className={cn('w-strip', className)}>
			{places.map((place, i) => (
				<img key={i} src={stripImage(place, night)} width={368} height={306} alt="" decoding="async" draggable={false} />
			))}
		</div>
	);
}
