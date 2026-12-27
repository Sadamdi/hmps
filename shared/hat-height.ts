import type { Hat } from './seasons';

/** Tinggi gambar Enco bertopi dibanding tanpa topi, per gerak. Dibuat bersama gambarnya di client/public/assets/musim. */
export const HAT_HEIGHT: Record<Hat, { walk: number; wave: number; read: number; cheer?: number; salute?: number }> = {
	bandana: { walk: 1.0, wave: 0.998, read: 0.994, cheer: 1.0 },
	blangkon: { walk: 1.0, wave: 1.0, read: 0.992, cheer: 0.998 },
	bunga: { walk: 1.0, wave: 1.0, read: 1.0, cheer: 1.0 },
	caping: { walk: 1.0, wave: 1.0, read: 0.997, cheer: 1.012 },
	daun: { walk: 1.002, wave: 1.0, read: 1.0, cheer: 1.0 },
	headphone: { walk: 1.002, wave: 1.0, read: 1.0, cheer: 1.0 },
	helm: { walk: 1.0, wave: 1.0, read: 0.992, cheer: 1.002 },
	ikat: { walk: 1.0, wave: 1.0, read: 1.0, salute: 1.0 },
	melati: { walk: 1.0, wave: 1.0, read: 1.0, salute: 1.0 },
	merahemas: { walk: 1.0, wave: 0.998, read: 0.994, cheer: 0.998 },
	pantai: { walk: 1.002, wave: 1.0, read: 1.0, cheer: 1.0 },
	peci: { walk: 1.0, wave: 0.997, read: 1.0, salute: 1.0 },
	pecihijau: { walk: 1.002, wave: 0.997, read: 1.0, cheer: 1.0 },
	pesta: { walk: 1.112, wave: 1.112, read: 1.118, cheer: 1.123 },
	santa: { walk: 1.084, wave: 1.092, read: 1.093, cheer: 1.1 },
	telinga: { walk: 1.0, wave: 1.002, read: 0.992, cheer: 1.017 },
	toga: { walk: 1.0, wave: 0.998, read: 0.994, cheer: 1.003 },
};
