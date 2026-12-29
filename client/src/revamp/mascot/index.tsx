import { useSeason } from '../season';
import { ToastAction } from '@/components/ui/toast';
import { useMobile } from '@/hooks/use-mobile';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/lib/auth';
import { softNavigate } from '@/lib/page-transitions';
import { useApiUrl, useTenant } from '@/lib/tenant-context';
import type { MascotFacts } from '@shared/mascot-facts';
import type { MascotPick, MascotTip } from '@shared/mascot-picks';
import type { UiConfig } from '@shared/ui-config';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';
import { useDashboardTodo } from '../dash-todo';
import type { EncoNews, EncoScene, OtakEnco } from './brain';
import { fillMessages, readSite } from './facts';
import { onChat, type ChatEvent } from './chat-events';
import type { ChatLife } from './chat-life';
import { did, openPage, readOn, type Deed } from './diary';
import { callName, fancy, nudge, personalLines, reward, setAccountName, temper, visit } from './mind';
import { setPocketOwner } from './pocket';
import { learn, markTold, nextPick, PACE, pickNews } from './picks';
import { watchPage } from './page-events';
import type { Player, PlayOptions } from './play';
import { heard, nextScene, pageKind, peekScene, reaction, remarkScene, tidy } from './scenes';
import { seeThings, thingAt, thingScene } from './things';
import { setAtlas } from './atlas';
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
/** Halaman yang alamatnya tidak menyebut jenisnya (404, halaman galat) menandai dirinya dengan data-enco-page. */
const kindNow = (path: string) => pageKind(document.querySelector<HTMLElement>('[data-enco-page]')?.dataset.encoPage ?? path, window.location.search);
const DEEDS: Partial<Record<string, Deed>> = { like: 'like', share: 'share', bookmark: 'bookmark', download: 'download' };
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
			storePath,
			// Di dashboard hanya pekerjaan yang dikabarkan; di halaman publik hanya isi situs
			news: site.news.filter((n) => n.id.startsWith('tugas') === inDashboard).map((n) => ({ ...n, href: n.href && `${basePath || ''}${n.href}` })),
		};
	}, [facts, store, todo, name, messages, inDashboard, basePath]);
}

/** Kabar yang sedang ditawarkan: satu per satu, diganti yang baru setelah jedanya. */
function useSuggestions(alive: boolean, config: MascotConfig, path: string, topic: string, storePath: string, brain: { current: OtakEnco | null }): EncoNews | null {
	const { basePath } = useTenant();
	const inDashboard = topic === 'dashboard';
	const { suggest } = config;
	const on = alive && config.speech && (inDashboard ? suggest.dashboard : suggest.enabled);
	const picksUrl = useApiUrl('/mascot/picks');
	const tipsUrl = useApiUrl('/mascot/tips');
	const read = async (url: string) => {
		const res = await fetch(url, { credentials: 'include' });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		return (await res.json()).data;
	};
	const { data: picks } = useQuery<MascotPick[]>({ queryKey: [picksUrl], queryFn: () => read(picksUrl), enabled: alive && !inDashboard, staleTime: 3 * 60_000, refetchOnWindowFocus: true, retry: false });
	// Peta isi: berita, event, album, karya, dan produk yang baru terbit ikut dikenali di kartu mana pun
	useEffect(() => setAtlas(picks ?? [], storePath, basePath ?? ''), [picks, storePath, basePath]);
	const { data: tips } = useQuery<MascotTip[]>({ queryKey: [tipsUrl], queryFn: () => read(tipsUrl), enabled: on && inDashboard, staleTime: 5 * 60_000, retry: false });
	const [offer, setOffer] = useState<EncoNews | null>(null);
	const told = useRef(new Set<string>());
	const local = basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
	const latest = useRef({ local, topic });
	latest.current = { local, topic };

	useEffect(() => {
		if (picks) learn(picks, local, topic);
	}, [picks, local, topic]);

	useEffect(() => {
		setOffer(null);
		const enco = brain.current;
		if (!on || !enco || !(inDashboard ? tips : picks)) return;
		let timer = 0;
		let current: { news: EncoNews; done: () => void; arm?: string } | null = null;
		const make = () => {
			if (inDashboard) {
				// Saran untuk halaman yang sedang dibuka didahulukan
				const left = (tips ?? []).filter((t) => !told.current.has(t.id));
				const tip = left.find((t) => latest.current.local.startsWith(`/dashboard/${t.area}`)) ?? left[0];
				// Sudah di halamannya: tanpa tombol, sebab kabar yang menuju halaman ini sendiri dilewati Enco
				const link = tip && tip.href !== latest.current.local ? { href: `${basePath || ''}${tip.href}`, tombol: tip.action } : null;
				current = tip ? { news: { id: `saran-${tip.id}`, teks: tip.text, papan: tip.board, ...link }, done: () => told.current.add(tip.id) } : null;
			} else {
				const found = nextPick({ picks: picks ?? [], suggest, path: latest.current.local, topic: latest.current.topic });
				const news = found && pickNews(found, storePath);
				current = found && news ? { news: { ...news, id: `${news.id}-${Date.now()}`, href: `${basePath || ''}${news.href}` }, done: () => markTold(found.pick.id, found.pick.kind, found.reason), arm: `pick:${found.pick.kind}` } : null;
			}
			setOffer(current?.news ?? null);
		};
		const [first, next] = PACE[suggest.pace];
		timer = window.setTimeout(make, first * 1000);
		enco.saatKabar = (news) => {
			if (news.id !== current?.news.id) return;
			current.done();
			if (current.arm) {
				// Belum tentu diabaikan: hitungannya dibatalkan bila tombolnya ditekan
				const { arm, news } = current;
				const quit = window.setTimeout(() => reward(arm, false), 9000);
				const opened = (ev: Event) => {
					if ((ev as CustomEvent<string>).detail !== news.href) return;
					window.clearTimeout(quit);
					window.removeEventListener('hmps:enco-open', opened);
					reward(arm, true);
				};
				window.addEventListener('hmps:enco-open', opened);
				window.setTimeout(() => window.removeEventListener('hmps:enco-open', opened), 9500);
			}
			window.clearTimeout(timer);
			timer = window.setTimeout(make, next * 1000);
		};
		return () => {
			window.clearTimeout(timer);
			enco.saatKabar = undefined;
		};
	}, [on, inDashboard, picks, tips, suggest, storePath, basePath, local, brain]);

	return on ? offer : null;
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
	const offer = useSuggestions(alive, config, path, topic, site.storePath, brain);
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
	const localPath = basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
	const playOptions = useRef<PlayOptions>(null!);
	// Tab halaman ada di ?tab=, jadi jenis halamannya dibaca saat dibutuhkan
	playOptions.current = { get page() { return kindNow(localPath); }, kinds: config.play.kinds, allowed: config.activities, hide: () => setMascotHidden(true) };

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
		enco.buka = (href) => {
			window.dispatchEvent(new CustomEvent('hmps:enco-open', { detail: href }));
			softNavigate(href);
		};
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

	// Ditekan: bermain dengan pengunjung. Tombol chat tetap di pojok, dan Enco menetap di sebelahnya.
	const playful = config.play.tap === 'play';
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco || !playful) return;
		let player: Player | null = null;
		let cancelled = false;
		enco.hormatiTombol = true;
		void import('./play').then(({ Player }) => {
			if (cancelled) return;
			player = new Player(enco, () => playOptions.current);
			enco.saatMain = (tap) => {
				heard();
				nudge(tap.cara === 'ketuk' ? (tap.beruntun > 2 ? 'playful' : 'cheerful') : 'calm', 0.02);
				enco.sifat = temper();
				player?.tap(tap);
			};
		}).catch(() => {
			/* jaringan putus: ketukan memakai sapaan bawaan */
		});
		// Alat uji (.agents/tools/situs/interaksi.mjs) memilih babaknya
		const play = (e: Event) => player?.play((e as CustomEvent<string>).detail);
		window.addEventListener('hmps:enco-play', play);
		return () => {
			cancelled = true;
			window.removeEventListener('hmps:enco-play', play);
			player?.stop();
			enco.saatMain = undefined;
			enco.hormatiTombol = false;
		};
	}, [alive, playful]);

	// Wataknya untuk pengunjung ini: bawaan tiap perangkat berbeda, lalu bergeser mengikuti kebiasaannya
	const { user: account } = useAuth();
	useEffect(() => {
		setPocketOwner(account?._id);
		setAccountName(account?.name);
	}, [account?._id, account?.name]);
	// Buku harian: halaman publik apa yang dibuka, berapa lama, dan sejauh mana dibaca
	useEffect(() => {
		if (!alive) return;
		let since = Date.now();
		let ready = false;
		const start = window.setTimeout(() => {
			ready = true;
			// Alamat lengkap: berita komunitas dikenang sebagai milik komunitasnya, juga saat ia sedang di situs utama
			openPage(path, kindNow(localPath).id, tidy(document.querySelector('main h1')?.textContent, 80));
		}, 1800);
		const note = () => {
			const now = Date.now();
			const room = document.documentElement.scrollHeight - innerHeight;
			if (ready && !document.hidden) readOn(Math.min(12, (now - since) / 1000), room > 40 ? scrollY / room : 1);
			since = now;
		};
		const timer = window.setInterval(note, 6000);
		return () => {
			window.clearTimeout(start);
			window.clearInterval(timer);
		};
	}, [alive, localPath]);
	useEffect(() => {
		visit(topic, localPath);
		if (alive && brain.current) brain.current.sifat = temper();
	}, [alive, topic, localPath]);

	// Jendela chat: Enco keluar dari tombolnya dan menemani mengobrol
	const chatOptions = useRef({ topic, allowed: config.activities, speech: config.speech });
	chatOptions.current = { topic, allowed: config.activities, speech: config.speech };
	useEffect(() => {
		const enco = brain.current;
		// Pengurus memilih Enco diam: ia tidak ikut ke jendela chat
		if (!alive || !enco || config.behavior === 'still') return;
		let life: ChatLife | null = null;
		let cancelled = false;
		// Kejadian yang datang selagi berkasnya diunduh ditunda, bukan dibuang
		let early: ChatEvent[] = [];
		let asked = false;
		const start = () => {
			if (asked) return;
			asked = true;
			void import('./chat-life').then(({ ChatLife }) => {
				if (cancelled) return;
				life = new ChatLife(enco, () => chatOptions.current);
				// Chat Enco yang sudah terbuka dikenali ChatLife sendiri; obrolan lain diputar ulang dari awal
				early.filter((e) => e.type !== 'open' || (e.where ?? 'ai') !== 'ai').forEach((e) => life?.tell(e));
				early = [];
			}).catch(() => {
				asked = false;
			});
		};
		const stop = onChat((event) => {
			start();
			if (life) life.tell(event);
			else early.push(event);
		});
		if (document.querySelector('[data-chat-panel="ai"]')) start();
		return () => {
			cancelled = true;
			stop();
			life?.stop();
		};
	}, [alive, config.behavior]);

	// Pilihan pengurus: Enco adalah tombol chat. Tombol bulat di pojok hanya muncul lagi selama ia tertutup tulisan atau tombol lain.
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco || playful) return;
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
	}, [alive, playful]);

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
			if (!document.querySelector('[data-chat-panel="ai"]')) brain.current?.ucap(playful ? 'Ketuk aku, kita main! Mau tanya? Tekan tombol chat.' : 'Mau tanya sesuatu? Ketuk aku.', 5000);
		}, 5000);
		return () => window.clearTimeout(timer);
	}, [alive, config.speech, playful]);

	// Dashboard penuh isian dan tombol, jadi Enco menetap di pojok kanan bawah
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		enco.hanyaLantai = enco.pojok = inDashboard;
		if (inDashboard) enco.kePojok();
		const besideChat = () => {
			const left = document.querySelector('[data-chat-panel="ai"]')?.getBoundingClientRect().left;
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
		// Event yang berjalan dan pekerjaan yang menunggu selalu dikabarkan; sisanya dipilihkan sesuai minat
		const own = config.suggest.enabled || inDashboard ? site.news.filter((n) => /^(event|tugas)-/.test(n.id)) : site.news;
		enco.kabarBaru = offer ? [...own, offer] : own;
	}, [alive, config.speech, config.suggest.enabled, inDashboard, site, offer]);

	// Adegan dirangkai saat dibutuhkan, dari isi halaman yang sedang terlihat
	useEffect(() => {
		const enco = brain.current;
		if (!alive || !enco) return;
		const options = { allowed: config.activities, speech: config.speech, corner: inDashboard, custom: config.scenes, personal: () => personalLines() };
		const things = { allowed: config.activities, speech: config.speech, dashboard: inDashboard };
		const mayPeek = config.activities.includes('play');
		// Ciluk ba, benda yang sedang terlihat, atau adegan halamannya; ciluk ba mengikuti selera pengunjung ini
		enco.adegan = () => {
			if (mayPeek && Math.random() < 0.2 * fancy('scene:peek')) return peekScene({ speech: config.speech, name: callName() });
			return (Math.random() < 0.55 ? thingScene(things) : null) ?? nextScene(kindNow(localPath), options);
		};
		enco.saatKetemu = () => {
			did('found', '');
			nudge('playful', 0.03);
			reward('scene:peek', true);
		};
		return () => {
			enco.adegan = null;
			enco.saatKetemu = undefined;
		};
	}, [alive, config.activities, config.speech, config.scenes, inDashboard, localPath, basePath]);

	// Tombol Coba di Dashboard > Settings
	useEffect(() => {
		if (!alive) return;
		const play = (e: Event) => brain.current?.mainkan((e as CustomEvent<EncoScene>).detail);
		// Dipakai alat uji (.agents/tools/situs/nangkring.mjs) untuk menyuruhnya nangkring tanpa menunggu
		const perch = (e: Event) => {
			type Kind = '' | 'gantung' | 'intip' | 'samping';
			const { detail } = e as CustomEvent<Kind | 'rumah' | { kind?: Kind; el: Element }>;
			if (detail === 'rumah') {
				const home = document.querySelector('.ai-chat-btn');
				return void (home && brain.current?.masuk(home, { pose: 'tempelKaca', t: 6, hadap: 0 }));
			}
			void (typeof detail === 'object' && detail ? brain.current?.nangkring(detail.kind, detail.el) : brain.current?.nangkring(detail));
		};
		// Dan memilih benda yang harus didatanginya (interaksi.mjs)
		const thing = (e: Event) => {
			const { detail } = e as CustomEvent<string>;
			if (detail === '?') return void (document.documentElement.dataset.encoThings = seeThings(false).map((t) => t.kind).join(' '));
			const { detail: chosen } = e as CustomEvent<string | Element>;
			const thing = chosen instanceof Element ? thingAt(chosen, false) ?? undefined : undefined;
			const scene = thingScene({ allowed: config.activities, speech: config.speech, dashboard: false, only: thing ? undefined : detail, thing });
			if (scene) void brain.current?.mainkan(scene);
		};
		// Ciluk ba: di balik elemen tertentu, atau di mana pun yang muat (semua-halaman.mjs, ciluk.mjs)
		const peek = (e: Event) => void brain.current?.mainkan(peekScene({ speech: config.speech, el: (e as CustomEvent<Element | undefined>).detail ?? undefined, name: callName() }));
		window.addEventListener('hmps:enco-peek', peek);
		window.addEventListener('hmps:enco-thing', thing);
		window.addEventListener('hmps:enco-scene', play);
		window.addEventListener('hmps:enco-perch', perch);
		return () => {
			window.removeEventListener('hmps:enco-peek', peek);
			window.removeEventListener('hmps:enco-thing', thing);
			window.removeEventListener('hmps:enco-scene', play);
			window.removeEventListener('hmps:enco-perch', perch);
		};
	}, [alive, config.activities, config.speech]);

	useEffect(() => {
		if (!alive || !config.reacts) return;
		let last = Date.now();
		return watchPage(
			() => brain.current,
			(name) => {
				const deed = DEEDS[name];
				if (deed && !inDashboard) did(deed);
				if (deed) heard();
				brain.current?.tanggapi(reaction(name, config.speech));
			},
			(heading) => {
				// Tidak di tiap bagian: ada jeda, dan peluangnya mengikuti selera pengunjung
				if (Date.now() - last < 16_000 || Math.random() > 0.62) return;
				const peek = config.activities.includes('play') && Math.random() < 0.45 * fancy('scene:peek');
				const scene = peek ? peekScene({ speech: config.speech, el: heading, name: callName() }) : remarkScene(kindNow(localPath), { allowed: config.activities, speech: config.speech, personal: () => personalLines() });
				if (scene && brain.current?.kejutkan(scene)) last = Date.now();
			},
			(el) => {
				// Yang sedang diperhatikan pengunjung: Enco datang dan bercerita tentang isinya
				if (Date.now() - last < 14_000 || Math.random() > 0.8) return;
				const thing = thingAt(el, inDashboard);
				const scene = thing && thing.know.says.length ? thingScene({ allowed: config.activities, speech: config.speech, dashboard: inDashboard, thing }) : null;
				if (scene && brain.current?.kejutkan(scene)) last = Date.now();
			},
		);
	}, [alive, config.reacts, config.speech, config.activities, inDashboard, localPath]);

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
