import { cn } from '@/lib/utils';
import deskDark from './campus/desk-dark.webp';
import deskLight from './campus/desk-light.webp';
import gateDark from './campus/gate-dark.webp';
import gateLight from './campus/gate-light.webp';
import photospotDark from './campus/photospot-dark.webp';
import photospotLight from './campus/photospot-light.webp';
import rektoratDark from './campus/rektorat-dark.webp';
import rektoratLight from './campus/rektorat-light.webp';
import saintekDark from './campus/saintek-dark.webp';
import saintekLight from './campus/saintek-light.webp';
import skylineDark from './campus/skyline-dark.webp';
import skylineLight from './campus/skyline-light.webp';
import skylineMobileDark from './campus/skyline-mobile-dark.webp';
import skylineMobileLight from './campus/skyline-mobile-light.webp';
import storeDark from './campus/store-dark.webp';
import storeLight from './campus/store-light.webp';
import studioDark from './campus/studio-dark.webp';
import studioLight from './campus/studio-light.webp';
import { useSky } from './world/sky';

/** Potongan kampus UIN Malang: gambar malam dan siang mengikuti suasana situs, tinggi asli untuk mencegah halaman bergeser. */
const PIECES = {
	saintek: { dark: saintekDark, light: saintekLight, height: 306 },
	rektorat: { dark: rektoratDark, light: rektoratLight, height: 358 },
	gate: { dark: gateDark, light: gateLight, height: 283 },
	desk: { dark: deskDark, light: deskLight, height: 361 },
	store: { dark: storeDark, light: storeLight, height: 369 },
	studio: { dark: studioDark, light: studioLight, height: 302 },
	photospot: { dark: photospotDark, light: photospotLight, height: 358 },
} as const;

export type CampusPieceName = keyof typeof PIECES;

export function CampusPiece({ name, side = 'right', className }: { name: CampusPieceName; side?: 'left' | 'right'; className?: string }) {
	const { night, sky } = useSky();
	const piece = PIECES[name];
	return (
		<img
			src={night ? piece.dark : piece.light}
			width={520}
			height={piece.height}
			alt=""
			aria-hidden="true"
			loading="lazy"
			decoding="async"
			draggable={false}
			className={cn('ui-campus w-graded', sky, side === 'left' ? 'is-left' : 'is-right', className)}
		/>
	);
}

/** Siluet kampus memanjang di dasar footer. */
export function CampusSkyline() {
	const { night: dark } = useSky();
	return (
		<picture aria-hidden="true">
			<source media="(max-width: 767px)" srcSet={dark ? skylineMobileDark : skylineMobileLight} width={780} height={240} />
			<img
				src={dark ? skylineDark : skylineLight}
				width={2880}
				height={360}
				alt=""
				loading="lazy"
				decoding="async"
				draggable={false}
				className="ui-skyline w-graded"
			/>
		</picture>
	);
}
