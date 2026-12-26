import { useSyncExternalStore } from 'react';

/**
 * off = tidak tampil; live = Enco 3D berjalan; still = gambar diam di footer (perangkat lemah, hemat data, atau gerak dikurangi).
 */
export type MascotPhase = 'off' | 'live' | 'still';

const HIDDEN_KEY = 'hmps-enco-hidden';

const readHidden = () => {
	try {
		return localStorage.getItem(HIDDEN_KEY) === '1';
	} catch {
		return false;
	}
};

let state = { phase: 'off' as MascotPhase, /** Enco 3D sedang bisa ditekan, jadi tombol chat cadangan tidak perlu tampil */ reachable: false, hidden: typeof window !== 'undefined' && readHidden() };
const listeners = new Set<() => void>();

const update = (patch: Partial<typeof state>) => {
	state = { ...state, ...patch };
	listeners.forEach((fn) => fn());
};

export const setMascotPhase = (phase: MascotPhase) => {
	if (state.phase !== phase) update({ phase });
};

export const setMascotReachable = (reachable: boolean) => {
	if (state.reachable !== reachable) update({ reachable });
};

/** Pilihan pengunjung sendiri, diingat di perangkatnya. */
export const setMascotHidden = (hidden: boolean) => {
	try {
		if (hidden) localStorage.setItem(HIDDEN_KEY, '1');
		else localStorage.removeItem(HIDDEN_KEY);
	} catch {
		/* penyimpanan ditolak: berlaku untuk kunjungan ini saja */
	}
	update({ hidden });
};

const subscribe = (fn: () => void) => {
	listeners.add(fn);
	return () => listeners.delete(fn);
};

export const useMascotState = () => useSyncExternalStore(subscribe, () => state, () => state);
