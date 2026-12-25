import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import deskDark from './campus/desk-dark.webp';
import deskLight from './campus/desk-light.webp';
import gateDark from './campus/gate-dark.webp';
import gateLight from './campus/gate-light.webp';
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

/** Potongan kampus UIN Malang: gambar malam dan siang mengikuti tema, tinggi asli untuk mencegah halaman bergeser. */
const PIECES = {
	saintek: { dark: saintekDark, light: saintekLight, height: 306 },
	rektorat: { dark: rektoratDark, light: rektoratLight, height: 358 },
	gate: { dark: gateDark, light: gateLight, height: 283 },
	desk: { dark: deskDark, light: deskLight, height: 361 },
	store: { dark: storeDark, light: storeLight, height: 369 },
} as const;

export type CampusPieceName = keyof typeof PIECES;

export function CampusPiece({ name, side = 'right', className }: { name: CampusPieceName; side?: 'left' | 'right'; className?: string }) {
	const { theme } = useTheme();
	const piece = PIECES[name];
	return (
		<img
			src={theme === 'dark' ? piece.dark : piece.light}
			width={520}
			height={piece.height}
			alt=""
			aria-hidden="true"
			loading="lazy"
			decoding="async"
			draggable={false}
			className={cn('ui-campus', side === 'left' ? 'is-left' : 'is-right', className)}
		/>
	);
}

/** Siluet kampus memanjang di dasar footer. */
export function CampusSkyline() {
	const { theme } = useTheme();
	const dark = theme === 'dark';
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
				className="ui-skyline"
			/>
		</picture>
	);
}
