import { useMobile } from '@/hooks/use-mobile';
import type { UiConfig } from '@shared/ui-config';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import type { OtakEnco } from './brain';
import { setMascotHidden, setMascotPhase, useMascotState } from './state';

type MascotConfig = UiConfig['mascot'];

const HEIGHT = {
	small: { mobile: 76, desktop: 104 },
	medium: { mobile: 92, desktop: 128 },
	large: { mobile: 108, desktop: 156 },
} as const;

/** Topik menentukan kegiatan dan kalimat Enco: membaca koran di berita, mengangkat kardus di toko, dan seterusnya. */
const TOPICS: [RegExp, keyof MascotConfig['messages']][] = [
	[/\/dashboard(\/|$)/, 'dashboard'],
	[/\/(berita|artikel)(\/|$)/, 'news'],
	[/\/(toko|encoderstore|keranjang)(\/|$)/i, 'store'],
	[/\/(library|galeri)(\/|$)/, 'gallery'],
	[/\/(ruang-mahasiswa|karya)(\/|$)/, 'works'],
];
const topicOf = (path: string) => TOPICS.find(([re]) => re.test(path))?.[1] ?? 'general';

/** Perangkat yang sebaiknya tidak menjalankan 3D: hemat data, memori kecil, tanpa WebGL2, atau gerak dikurangi. */
function prefersStill(): boolean {
	const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
	if (nav.connection?.saveData || (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2) return true;
	return typeof WebGL2RenderingContext === 'undefined';
}

/** Menunggu halaman selesai dimuat dan browser senggang, supaya Enco tidak pernah memperlambat isi halaman. */
function whenIdle(run: () => void): () => void {
	let timer = 0;
	const start = () => {
		timer = window.setTimeout(() => ('requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 4000 }) : run()), 2500);
	};
	// Video atau peta dari situs lain yang macet bisa menahan peristiwa `load` tanpa batas, jadi ada batas tunggunya
	let limit = 0;
	const loaded = () => {
		window.clearTimeout(limit);
		window.removeEventListener('load', loaded);
		start();
	};
	if (document.readyState === 'complete') start();
	else {
		window.addEventListener('load', loaded);
		limit = window.setTimeout(loaded, 12_000);
	}
	return () => {
		window.clearTimeout(timer);
		window.clearTimeout(limit);
		window.removeEventListener('load', loaded);
	};
}

export default function Mascot({ config }: { config: MascotConfig }) {
	const [path] = useLocation();
	const isMobile = useMobile();
	const { hidden } = useMascotState();
	const brain = useRef<OtakEnco | null>(null);
	const [alive, setAlive] = useState(false);

	const topic = topicOf(path);
	const shown = config.enabled && !hidden && (config.showOnMobile || !isMobile) && (config.showInDashboard || topic !== 'dashboard');
	const height = HEIGHT[config.size][isMobile ? 'mobile' : 'desktop'];
	const latest = useRef({ config, height, topic });
	latest.current = { config, height, topic };

	useEffect(() => {
		if (!shown) return setMascotPhase('off');
		if (prefersStill()) return setMascotPhase('still');
		let cancelled = false;
		const cancelIdle = whenIdle(async () => {
			try {
				const { createBrain } = await import('./create');
				if (cancelled) return;
				const made = await createBrain(latest.current.height);
				if (cancelled) return made.hancur();
				brain.current = made;
				setAlive(true);
				setMascotPhase('live');
			} catch {
				if (!cancelled) setMascotPhase('still');
			}
		});
		return () => {
			cancelled = true;
			cancelIdle();
			brain.current?.hancur();
			brain.current = null;
			setAlive(false);
		};
	}, [shown]);

	// Pengaturan dan halaman diterapkan ke Enco yang sudah berjalan, tanpa memuat ulang model
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		enco.kata = config.speech ? config.messages : { greetings: config.messages.greetings };
		enco.atur(config.behavior === 'still' ? 'diam' : 'bebas');
		enco.piksel(config.look === 'pixel');
		enco.tBiasa = height;
		enco.besar(height);
		enco.saatSentuh = (n) => {
			if (n !== 1) return;
			window.setTimeout(() => {
				if (brain.current !== enco) return;
				const choices: [string, () => void][] = [['Sembunyikan Enco', () => setMascotHidden(true)]];
				if (document.querySelector('.ai-chat-btn')) choices.unshift(['Tanya Enco', () => window.dispatchEvent(new CustomEvent('hmps:open-chat'))]);
				enco.ajak('Ada yang bisa kubantu?', choices);
			}, 1300);
		};
	}, [alive, config, height]);

	useEffect(() => {
		if (alive) brain.current?.kabari('halaman', topic);
	}, [alive, topic]);

	// Menutup mata saat password diketik, di halaman mana pun
	useEffect(() => {
		if (!alive) return;
		const isPassword = (e: FocusEvent) => e.target instanceof HTMLInputElement && e.target.type === 'password';
		const onIn = (e: FocusEvent) => isPassword(e) && brain.current?.kabari('sandi');
		const onOut = (e: FocusEvent) => isPassword(e) && brain.current?.selesai('sandi');
		document.addEventListener('focusin', onIn);
		document.addEventListener('focusout', onOut);
		return () => {
			document.removeEventListener('focusin', onIn);
			document.removeEventListener('focusout', onOut);
		};
	}, [alive]);

	return null;
}
