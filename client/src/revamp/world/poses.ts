import type { Place, Pose } from '@shared/world';

export type VisiblePose = Exclude<Pose, 'none'>;
/** Ditambah dua gerak untuk halaman masuk dan halaman galat */
export type FigurePose = VisiblePose | 'puzzled' | 'shy';

const images = (files: Record<string, string>) =>
	Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -5), url])) as Record<FigurePose, string>;

/** Gambar diam Enco: bingkai pertama dari gambar bergeraknya, jadi kotaknya sama persis dan bisa saling ditukar. */
export const POSE_IMAGE = images(import.meta.glob<string>(['./img/enco/*.webp', '!./img/enco/walk*.webp'], { eager: true, query: '?url', import: 'default' }));
/** Gambar bergerak, berulang tanpa putus. Direkam dari model 3D Enco. */
export const POSE_MOVE = images(import.meta.glob<string>('./img/enco/move/*.webp', { eager: true, query: '?url', import: 'default' }));

/** Yang dilakukan Enco saat berhenti di suatu tempat. */
export const PLACE_POSE: Record<Place, VisiblePose> = {
	villa: 'wave',
	gate: 'wave',
	saintek: 'study',
	garden: 'drink',
	mosque: 'wave',
	flags: 'flag',
	rektorat: 'salute',
	laptop: 'laptop',
	hall: 'think',
	bazaar: 'carry',
	court: 'trophy',
	stage: 'dance',
	arena: 'cheer',
	store: 'carry',
	board: 'read',
	gallery: 'photo',
	studio: 'announce',
	photospot: 'selfie',
	path: 'wave',
};
