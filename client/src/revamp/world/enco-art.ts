import { HAT_HEIGHT } from '@shared/hat-height';
import { SEASON_ASSETS, type Hat } from '@shared/seasons';
import { POSE_IMAGE, POSE_MOVE, type FigurePose } from './poses';

export interface EncoArt {
	still: string;
	move: string;
	/** Topi menambah tinggi gambar; pembesaran ini menjaga ukuran badannya */
	scale: number;
}

/** Gerak yang tersedia dengan topi. Gerak lain memakai yang paling mirip. */
const NEAR: Record<FigurePose, 'wave' | 'read' | 'cheer'> = {
	wave: 'wave', point: 'wave', salute: 'wave', selfie: 'wave', photo: 'wave', announce: 'wave', puzzled: 'wave', shy: 'wave',
	read: 'read', study: 'read', laptop: 'read', work: 'read', think: 'read', drink: 'read',
	cheer: 'cheer', flag: 'cheer', trophy: 'cheer', dance: 'cheer', carry: 'cheer',
};

export function encoArt(pose: FigurePose, hat: Hat | ''): EncoArt {
	const sizes = hat && (HAT_HEIGHT[hat] as Record<string, number>);
	if (!sizes) return { still: POSE_IMAGE[pose], move: POSE_MOVE[pose], scale: 1 };
	// Topi untuk hari khidmat punya gerak hormat sebagai ganti bersorak
	const near = pose === 'salute' && sizes.salute ? 'salute' : NEAR[pose] === 'cheer' && !sizes.cheer ? 'salute' : NEAR[pose];
	const file = `${SEASON_ASSETS}/${hat}-${near}`;
	return { still: `${file}.webp`, move: `${file}-move.webp`, scale: sizes[near] };
}

const WALK = Object.values(import.meta.glob<string>('./img/enco/walk*.webp', { eager: true, query: '?url', import: 'default' }));
/** Delapan langkah kaki, menghadap ke kanan. */
export function encoWalk(hat: Hat | ''): { frames: string[]; scale: number } {
	return hat ? { frames: WALK.map((_, i) => `${SEASON_ASSETS}/${hat}-walk${i}.webp`), scale: HAT_HEIGHT[hat].walk } : { frames: WALK, scale: 1 };
}
