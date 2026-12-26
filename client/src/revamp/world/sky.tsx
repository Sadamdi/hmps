import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { TIME_LABEL, timeAt, TIMES, type Time } from '@shared/world';
import { useEffect, useSyncExternalStore } from 'react';
import { useUiConfig } from '../use-ui-config';
import './sky.css';

/**
 * Suasana ilustrasi (pagi, siang, sore, malam) menurut jam di perangkat pengunjung.
 * Satu penyimpanan untuk seluruh halaman, jadi kepala halaman, isi, dan footer selalu serasi.
 * Gambar kampusnya hanya siang dan malam; pagi dan sore memakai gambar siang dengan warna cahayanya sendiri (sky.css).
 */
let picked: Time | null = null;
let minute = minuteNow();
let timer = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function minuteNow() {
	const now = new Date();
	return now.getHours() * 60 + now.getMinutes();
}
function tick() {
	if (minute === minuteNow()) return;
	minute = minuteNow();
	emit();
}
function subscribe(listener: () => void) {
	if (!listeners.size) {
		timer = window.setInterval(tick, 20_000);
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

/** Lihat suasana lain untuk sementara; null = kembali ke pengaturan situs. */
export function pickTime(time: Time | null) {
	picked = time;
	emit();
}

export function useSky(): { time: Time; night: boolean; /** Kelas pemberi warna langit dan cahaya */ sky: string } {
	const { config } = useUiConfig();
	const { theme } = useTheme();
	const { mode, starts } = config.sky;
	const time = useSyncExternalStore(subscribe, () => picked ?? (mode === 'clock' ? timeAt(minute, starts) : mode === 'theme' ? (theme === 'dark' ? 'night' : 'day') : mode));
	return { time, night: time === 'night', sky: `w-time is-${time}` };
}

/** Matahari atau bulan. Bila diizinkan, menekannya mengganti suasana. */
export function SkyOrb({ className, still }: { className?: string; still?: boolean }) {
	const { config } = useUiConfig();
	const { time } = useSky();
	if (still || !config.sky.pick) return <i aria-hidden="true" className={cn('w-orb', className)} />;
	const next = TIMES[(TIMES.indexOf(time) + 1) % TIMES.length];
	return (
		<button type="button" onClick={() => pickTime(next)} aria-label={`Suasana ${TIME_LABEL[time].toLowerCase()}. Ganti ke ${TIME_LABEL[next].toLowerCase()}`} title={`Lihat suasana ${TIME_LABEL[next].toLowerCase()}`} className={cn('w-orb', className)} />
	);
}

/** Pilihan suasana untuk pratinjau dashboard; kembali mengikuti pengaturan saat ditutup. */
export function TimePicker() {
	const { time } = useSky();
	useEffect(() => () => pickTime(null), []);
	return (
		<div role="group" aria-label="Suasana pratinjau" className="flex flex-wrap gap-1">
			{TIMES.map((t) => (
				<button key={t} type="button" aria-pressed={t === time} onClick={() => pickTime(t)} className={cn('min-h-11 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', t === time ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
					{TIME_LABEL[t]}
				</button>
			))}
		</div>
	);
}
