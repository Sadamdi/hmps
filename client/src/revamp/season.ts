import type { UiConfig } from '@shared/ui-config';
import { jakartaDate, seasonById, seasonOn, type ActiveSeason, type SeasonId } from '@shared/seasons';
import { useMemo, useSyncExternalStore } from 'react';
import { useUiConfig } from './use-ui-config';

/** Tema musiman yang sedang berlaku. Satu penyimpanan untuk seluruh halaman, jadi hiasan, topi Enco, dan ucapannya selalu serasi. */
export interface Season extends ActiveSeason {
	/** Pilihan pengurus sudah diperhitungkan */
	hat: ActiveSeason['def']['hat'];
	bits: ActiveSeason['def']['bits'];
	fireworks: boolean;
	/** Menggeser urutan hiasan supaya tidak selalu sama di tiap kunjungan */
	turn: number;
}

export interface Preview {
	/** Tema yang sedang dilihat; null = menurut kalender */
	id: SeasonId | null;
	/** Pengaturan yang belum disimpan */
	settings: UiConfig['seasons'];
}

const turn = Math.random() < 0.5 ? 0 : 1;
let preview: Preview | null = null;
let today = jakartaDate();
let timer = 0;
let current: Season | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function tick() {
	if (today === jakartaDate()) return;
	today = jakartaDate();
	emit();
}
function subscribe(listener: () => void) {
	if (!listeners.size) {
		timer = window.setInterval(tick, 60_000);
		document.addEventListener('visibilitychange', tick);
	}
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
		if (listeners.size) return;
		window.clearInterval(timer);
		document.removeEventListener('visibilitychange', tick);
	};
}

/** Pratinjau dashboard; null = kembali ke pengaturan yang tersimpan. */
export function previewSeason(value: Preview | null) {
	preview = value;
	emit();
}

export function useSeason(): Season | null {
	const { config } = useUiConfig();
	const date = useSyncExternalStore(subscribe, () => today);
	const trial = useSyncExternalStore(subscribe, () => preview);
	const settings = trial?.settings ?? config.seasons;
	return useMemo(() => {
		const active = trial?.id ? seasonById(trial.id, date) : seasonOn(date, settings);
		current = active && { ...active, hat: settings.hats ? active.def.hat : '', bits: settings.bits ? active.def.bits : '', fireworks: settings.bits && !!active.def.fireworks, turn };
		return current;
	}, [settings, date, trial]);
}

/** Untuk kode di luar React (adegan Enco). */
export const seasonNow = () => current;
