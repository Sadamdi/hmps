export interface RunOptions {
	brand: string;
	logo?: string;
	title: string;
	text: string;
	/** Baris kecil di bawah tombol selama situs belum siap */
	waiting?: string;
	atlas: { tall: number; frames: Record<string, number[]> };
	images: Record<'atlas' | 'campusDay' | 'campusNight' | 'parkDay' | 'parkNight', string>;
	game?: boolean;
	check?: () => Promise<boolean>;
	/** Jeda pemeriksaan dalam milidetik */
	every?: number;
	onReady?: () => void;
	links?: { label: string; href: string }[];
}
export function createRun(root: HTMLElement, options: RunOptions): () => void;
