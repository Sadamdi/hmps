import { useSeason } from '../season';
import { ToastAction } from '@/components/ui/toast';
import { useMobile } from '@/hooks/use-mobile';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import { softNavigate } from '@/lib/page-transitions';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import type { MascotFacts } from '@shared/mascot-facts';
import type { UiConfig } from '@shared/ui-config';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useDashboardTodo } from '../dash-todo';
import type { EncoScene, OtakEnco } from './brain';
import { fillMessages, readSite } from './facts';
import { watchPage } from './page-events';
import { nextScene, pageKind, reaction } from './scenes';
import { setMascotHidden, setMascotPhase, setMascotReachable, useMascotState } from './state';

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
	[/\/events(\/|$)/, 'events'],
	[/\/prodi(\/|$)/, 'campus'],
	[/\/(kelembagaan|profil)(\/|$)/, 'organization'],
];
const TAP_HINT_KEY = 'hmps-enco-ketuk';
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

/** Isi situs untuk kalimat Enco. Baru diminta setelah Enco tampil, supaya tidak menambah beban halaman. */
function useSiteNews(alive: boolean, messages: MascotConfig['messages'], inDashboard: boolean) {
	const { basePath } = useTenant();
	const { user } = useAuth();
	const factsUrl = useApiUrl('/mascot/facts');
	const storeUrl = useApiUrl('/store/public/settings');
	const read = async (url: string) => {
		const res = await fetch(url, { credentials: 'include' });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return res.json();
	};
	const { data: facts } = useQuery<MascotFacts>({ queryKey: [factsUrl], queryFn: async () => (await read(factsUrl)).data, enabled: alive, staleTime: 5 * 60_000, retry: false });
	const { data: store } = useQuery<{ navbarPath?: string }>({ queryKey: [storeUrl], queryFn: () => read(storeUrl), enabled: alive, staleTime: 60_000, retry: false });
	const { data: todo } = useDashboardTodo();
	const name = user?.name?.trim().split(/\s+/)[0];
	return useMemo(() => {
		const storePath = `/${String(store?.navbarPath || '/toko').replace(/^\/+|\/+$/g, '')}`;
		const site = readSite({ facts, name, todo: inDashboard ? todo : undefined, storePath, now: new Date() });
		return {
			lines: fillMessages(messages, site.values),
			// Di dashboard hanya pekerjaan yang dikabarkan; di halaman publik hanya isi situs
			news: site.news.filter((n) => n.id.startsWith('tugas') === inDashboard).map((n) => ({ ...n, href: n.href && `${basePath || ''}${n.href}` })),
		};
	}, [facts, store, todo, name, messages, inDashboard, basePath]);
}

const SPOT_KEY = 'hmps-enco-spot';
type Spot = { x: number; y: number };
const readSpot = (): Spot | null => {
	try {
		const spot = JSON.parse(localStorage.getItem(SPOT_KEY) || 'null');
		return Number.isFinite(spot?.x) && Number.isFinite(spot?.y) ? spot : null;
	} catch {
		return null;
	}
};
const saveSpot = (spot: Spot | null) => {
	try {
		if (spot) localStorage.setItem(SPOT_KEY, JSON.stringify(spot));
		else localStorage.removeItem(SPOT_KEY);
	} catch {
		/* penyimpanan ditolak: berlaku untuk kunjungan ini saja */
	}
};

export default function Mascot({ config }: { config: MascotConfig }) {
	const [path] = useLocation();
	const { basePath } = useTenant();
	const isMobile = useMobile();
	const { hidden } = useMascotState();
	const brain = useRef<OtakEnco | null>(null);
	const [alive, setAlive] = useState(false);

	const topic = topicOf(path);
	const inDashboard = topic === 'dashboard';
	const site = useSiteNews(alive, config.messages, inDashboard);
	const shown = config.enabled && !hidden && (config.showOnMobile || !isMobile) && (config.showInDashboard || topic !== 'dashboard');
	const { toast } = useToast();

	// Begitu disembunyikan, cara memunculkannya lagi langsung diberitahukan
	const wasHidden = useRef(hidden);
	useEffect(() => {
		if (hidden && !wasHidden.current && config.enabled) {
			toast({
				title: 'Enco disembunyikan',
				description: 'Munculkan lagi kapan saja dari jendela chat.',
				action: <ToastAction altText="Tampilkan Enco lagi" onClick={() => setMascotHidden(false)}>Tampilkan lagi</ToastAction>,
			});
		}
		wasHidden.current = hidden;
	}, [hidden, config.enabled, toast]);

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
		enco.boleh = config.speech ? config.activities : config.activities.filter((a) => a !== 'talk' && a !== 'news');
		enco.semangat = config.energy;
		enco.buka = (href) => softNavigate(href);
		enco.atur(config.behavior === 'still' ? 'diam' : 'bebas');
		enco.piksel(config.look === 'pixel');
		enco.tBiasa = height;
		enco.besar(height);
		enco.saatSentuh = (n) => {
			if (n !== 1) return;
			window.setTimeout(() => {
				if (brain.current !== enco) return;
				enco.ajak('Mau aku istirahat dulu?', [['Sembunyikan Enco', () => setMascotHidden(true)]]);
			}, 1300);
		};
	}, [alive, config, height]);

	const hat = useSeason()?.hat ?? '';
	useEffect(() => {
		if (alive) brain.current?.topi(hat);
	}, [alive, hat]);

	// Enco adalah tombol chat. Tombol bulat di pojok hanya muncul lagi selama ia tertutup tulisan atau tombol lain.
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		let timer = 0;
		enco.saatKlik = () => {
			const button = document.querySelector('.ai-chat-btn');
			if (!button || button.getAttribute('aria-expanded') === 'true') return false;
			window.dispatchEvent(new CustomEvent('hmps:open-chat'));
			return true;
		};
		enco.saatBisa = (reachable) => {
			window.clearTimeout(timer);
			timer = window.setTimeout(() => setMascotReachable(reachable), reachable ? 700 : 1200);
		};
		enco.saatBisa(enco.bisa ?? false);
		return () => {
			window.clearTimeout(timer);
			enco.saatKlik = undefined;
			enco.saatBisa = undefined;
			setMascotReachable(false);
		};
	}, [alive]);

	// Tempat pilihan pengunjung diingat di perangkatnya dan berlaku di semua halaman
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		const spot = readSpot();
		if (spot) enco.taruhDi(spot);
		enco.saatPindah = saveSpot;
		return () => {
			enco.saatPindah = undefined;
		};
	}, [alive]);

	// Pengunjung baru diberi tahu sekali bahwa Enco bisa ditanyai
	useEffect(() => {
		if (!alive || !config.speech) return;
		const timer = window.setTimeout(() => {
			if (!document.querySelector('.ai-chat-btn')) return;
			try {
				if (localStorage.getItem(TAP_HINT_KEY)) return;
				localStorage.setItem(TAP_HINT_KEY, '1');
			} catch {
				return;
			}
			brain.current?.ucap('Mau tanya sesuatu? Ketuk aku.', 5000);
		}, 5000);
		return () => window.clearTimeout(timer);
	}, [alive, config.speech]);

	// Dashboard penuh isian dan tombol, jadi Enco menetap di pojok kanan bawah
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		enco.hanyaLantai = enco.pojok = inDashboard;
		if (inDashboard) enco.kePojok();
		const besideChat = () => {
			const left = document.querySelector('[data-chat-panel]')?.getBoundingClientRect().left;
			enco.batasKanan = left !== undefined && left > enco.tBiasa * 1.4 ? left - 8 : null;
		};
		besideChat();
		window.addEventListener('hmps:chat-toggled', besideChat);
		return () => window.removeEventListener('hmps:chat-toggled', besideChat);
	}, [alive, inDashboard, height]);

	useEffect(() => {
		if (alive) brain.current?.kabari('halaman', topic);
	}, [alive, topic]);

	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		enco.kata = config.speech ? site.lines : { greetings: site.lines.greetings };
		enco.kabarBaru = site.news;
	}, [alive, config.speech, site]);

	// Adegan dirangkai saat dibutuhkan, dari isi halaman yang sedang terlihat
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		const options = { allowed: config.activities, speech: config.speech, corner: inDashboard, custom: config.scenes };
		const local = basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
		enco.adegan = () => nextScene(pageKind(local, window.location.search), options);
		return () => {
			enco.adegan = null;
		};
	}, [alive, config.activities, config.speech, config.scenes, inDashboard, path, basePath]);

	// Tombol Coba di Dashboard > Settings
	useEffect(() => {
		if (!alive) return;
		const play = (e: Event) => brain.current?.mainkan((e as CustomEvent<EncoScene>).detail);
		// Dipakai alat uji (.agents/tools/situs/nangkring.mjs) untuk menyuruhnya nangkring tanpa menunggu
		const perch = (e: Event) => void brain.current?.nangkring((e as CustomEvent<'' | 'gantung' | 'intip'>).detail);
		window.addEventListener('hmps:enco-scene', play);
		window.addEventListener('hmps:enco-perch', perch);
		return () => {
			window.removeEventListener('hmps:enco-scene', play);
			window.removeEventListener('hmps:enco-perch', perch);
		};
	}, [alive]);

	useEffect(() => (alive && config.reacts ? watchPage(() => brain.current, (name) => brain.current?.tanggapi(reaction(name, config.speech))) : undefined), [alive, config.reacts, config.speech]);

	// Pemberitahuan di pojok layar: ikut senang bila berhasil, bingung bila gagal
	const { toasts } = useToast();
	const latestToast = toasts[0];
	useEffect(() => {
		if (!alive || !config.reacts || !latestToast) return;
		const inCart = typeof latestToast.title === 'string' && /keranjang/i.test(latestToast.title);
		brain.current?.kabari(latestToast.variant === 'destructive' ? 'salah' : inCart ? 'keranjang' : 'berhasil');
	}, [alive, config.reacts, latestToast?.id]);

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
