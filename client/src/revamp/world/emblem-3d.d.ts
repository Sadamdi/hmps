import type { EmblemPart } from './emblem-data';

export interface Emblem3d {
	/** Bagian yang diangkat dan dinyalakan; null = semuanya */
	focus(parts: readonly EmblemPart[] | null): void;
	explode(on: boolean): void;
	setSway(on: boolean): void;
	dispose(): void;
}
/** `coin` = gambar logo pada keping, untuk situs yang tidak punya bentuk vektor sendiri. */
export function createEmblem(box: HTMLElement, onPick: (part: EmblemPart | null) => void, options?: { sway?: boolean; coin?: string }): Emblem3d;
