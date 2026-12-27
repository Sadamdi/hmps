import { QuerySectionError } from '@/components/public/query-section-error';
import { PublicSectionHeader } from '@/components/public/section-header';
import { SimpleSelect } from '@/components/public/SimpleSelect';
import { usePublicBrand } from '@/hooks/use-public-brand';
import { useTenant } from '@/lib/tenant-context';
import { cutout, thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import type { UiConfig } from '@shared/ui-config';
import { defaultLogo, guessRoom, ROOM_COLOR, type Room } from '@shared/world';
import { ArrowLeft, ArrowRight, Building2, Contact, Network, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { groupSize, memberKey, type OrgGroup, type OrgMember } from '../organization';
import { Link } from 'wouter';
import { useOrganization } from '../use-organization';
import { useUiConfig } from '../use-ui-config';
import { useSky } from './sky';
import { Strip } from './strip';
import './world.css';

const files = (glob: Record<string, string>) => (room: Room) => Object.entries(glob).find(([path]) => path.endsWith(`/${room}.webp`))?.[1] ?? '';
const roomImage = files(import.meta.glob<string>('./img/room/*.webp', { eager: true, query: '?url', import: 'default' }));
const roomLogo = files(import.meta.glob<string>('./img/logo/*.webp', { eager: true, query: '?url', import: 'default' }));

interface Division extends OrgGroup {
	room: Room;
	/** Latar ruang: unggahan dari dashboard atau gambar bawaan */
	backdrop: string;
	logo: string;
	people: OrgMember[];
}

const vars = (v: Record<string, string | number>) => v as CSSProperties;
const roomStyle = (d: Division) => ({ ...vars({ '--w': ROOM_COLOR[d.room] }), backgroundImage: `url(${d.backdrop})` });
/** Jabatan tanpa nama divisinya; nama divisi sudah tertulis di sebelahnya */
const role = (position: string) => position.replace(/\s+Himpunan\b/i, '').replace(/\s+Divisi\s.*$/i, '');
/** Ketua di tengah, yang lain bergantian ke kiri dan kanan */
function centred<T>(items: T[]): T[] {
	const out: T[] = [];
	items.forEach((item, i) => (i % 2 ? out.unshift(item) : out.push(item)));
	return out;
}

/**
 * Orang yang dimaksud jari. Foto berdiri rapat, jadi kotak satu orang bisa menutupi temannya:
 * yang dipilih adalah yang tengahnya paling dekat di baris terdepan yang kepalanya setinggi titik itu.
 */
function personAt(stage: HTMLElement, x: number, y: number): HTMLElement | undefined {
	const rows = Array.from(stage.querySelectorAll<HTMLElement>('.w-crew')).reverse();
	let last: HTMLElement | undefined;
	for (const row of rows) {
		let best: HTMLElement | undefined;
		let gap = Infinity;
		for (const el of Array.from(row.querySelectorAll<HTMLElement>('button[data-person]'))) {
			const r = el.getBoundingClientRect();
			const d = Math.abs(x - (r.left + r.width / 2));
			if (d < gap && d < Math.max(r.width, 44)) [best, gap] = [el, d];
		}
		if (!best) continue;
		last = best;
		if (y >= best.getBoundingClientRect().top - 2) return best;
	}
	return last && y >= last.getBoundingClientRect().top - 24 ? last : undefined;
}

/** Tekan atau geser jari di atas barisan untuk memilih orang. Papan ketik tetap memakai tombolnya sendiri. */
function pointing(onPick: (index: number) => void) {
	const pick = (e: MouseEvent<HTMLElement>) => {
		const el = personAt(e.currentTarget, e.clientX, e.clientY);
		if (el) onPick(Number(el.dataset.person));
	};
	return {
		onClick: (e: MouseEvent<HTMLElement>) => {
			if (e.detail > 0) pick(e);
			else {
				const el = (e.target as HTMLElement).closest<HTMLElement>('button[data-person]');
				if (el) onPick(Number(el.dataset.person));
			}
		},
		onPointerMove: (e: PointerEvent<HTMLElement>) => {
			if (e.pointerType !== 'mouse' && e.buttons) pick(e);
		},
	};
}

/** Orang yang berdiri. Lebarnya mengikuti foto; tanpa foto diganti papan inisial. */
function Person({ member, small }: { member: OrgMember; small?: boolean }) {
	const [failed, setFailed] = useState(false);
	useEffect(() => setFailed(false), [member.imageUrl]);
	if (!member.imageUrl || failed) {
		const initials = member.name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
		return <span aria-hidden className="w-nophoto">{initials}</span>;
	}
	return (
		<img
			src={cutout(member.imageUrl, small ? 'cut-s' : 'cut')}
			alt=""
			height={small ? 220 : 440}
			loading="lazy"
			decoding="async"
			draggable={false}
			onLoad={(e) => {
				const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
				if (h) (e.currentTarget.closest('[data-person]') as HTMLElement | null)?.style.setProperty('--r', String(Math.min(1, w / h)));
			}}
			onError={() => setFailed(true)}
		/>
	);
}

function Logo({ division, className }: { division: Division; className?: string }) {
	return division.logo ? <img src={thumb(division.logo, 320)} alt="" loading="lazy" decoding="async" className={cn('w-logo', className)} /> : null;
}

function NamePlate({ member }: { member?: OrgMember }) {
	return <div aria-live="polite" className="w-nameplate">{member ? <><b>{member.name}</b>{member.position}</> : null}</div>;
}

function DivisionTabs({ divisions, active, onPick, all }: { divisions: Division[]; active: string; onPick: (id: string) => void; /** Tambahkan pilihan semua divisi */ all?: boolean }) {
	return (
		<div role="group" aria-label="Pilih divisi" className="ui-chips w-divisions">
			{all ? <button type="button" aria-pressed={!active} onClick={() => onPick('')} className={cn('ui-chip ui-press', !active && 'is-active')}>Semua</button> : null}
			{divisions.map((d) => (
				<button key={d.id} type="button" aria-pressed={d.id === active} onClick={() => onPick(d.id)} className={cn('ui-chip ui-press', d.id === active && 'is-active')}>
					<Logo division={d} />
					{d.label}
				</button>
			))}
		</div>
	);
}

/** Barisan orang di dalam satu ruang; lebih dari 14 orang dibagi dua baris. */
function Crew({ division, picked }: { division: Division; /** Diisi bila orangnya bisa dipilih; penekanannya ditangani panggungnya */ picked?: OrgMember }) {
	const rows = division.people.length > 14 ? [division.people.slice(Math.ceil(division.people.length / 2)), division.people.slice(0, Math.ceil(division.people.length / 2))] : [division.people];
	return (
		<>
			{rows.map((people, r) => (
				<div key={r} className={cn('w-crew', rows.length > 1 && r === 0 && 'is-back')}>
					{centred(people).map((m, i) => {
						const className = m === division.people[0] ? 'is-leader' : undefined;
						return picked ? (
							<button key={memberKey(m, i)} type="button" data-person={division.people.indexOf(m)} aria-label={`${m.name}, ${m.position}`} aria-pressed={m === picked} className={className}><Person member={m} /></button>
						) : (
							<span key={memberKey(m, i)} data-person className={className}><Person member={m} small /></span>
						);
					})}
				</div>
			))}
		</>
	);
}

/** Kartu semua orang di satu divisi; menekannya membalik kartu. */
function Cards({ division: d, period }: { division: Division; period: string }) {
	const [flipped, setFlipped] = useState<Set<string>>(new Set());
	return (
		<ul className="w-deck" style={vars({ '--w': ROOM_COLOR[d.room] })}>
			{d.people.map((m, i) => {
				const key = memberKey(m, i);
				const back = flipped.has(key);
				return (
					<li key={key}>
						<button
							type="button"
							aria-pressed={back}
							aria-label={`${m.name}, ${m.position}. Tekan untuk membalik.`}
							onClick={() => setFlipped((old) => { const next = new Set(old); if (!next.delete(key)) next.add(key); return next; })}
							className={cn('w-card', back && 'is-flipped', i === 0 && 'is-gold')}>
							<span className="w-face">
								<span data-person className="w-card-art" style={{ backgroundImage: `url(${d.backdrop})` }}><Logo division={d} /><Person member={m} /></span>
								<span className="w-card-name"><b>{m.name}</b><span>{role(m.position)}</span></span>
							</span>
							<span aria-hidden className="w-face is-back"><Logo division={d} /><b>{d.label}</b><span>{m.position}</span><span>Periode {period}</span></span>
						</button>
					</li>
				);
			})}
		</ul>
	);
}

/** Gedung sekretariat dilihat dari dalam; tiap divisi punya ruang yang bisa dimasuki. */
function Building({ divisions, siteLogo, period }: { divisions: Division[]; siteLogo: string; period: string }) {
	const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).get('divisi') || '');
	const inside = divisions.find((d) => d.id === open);
	const [picked, setPicked] = useState<OrgMember>();
	const top = useRef<HTMLDivElement>(null);
	const enter = (id: string) => {
		setOpen(id);
		setPicked(undefined);
		// Ruang jauh di bawah: bawa pandangan ke ruang yang baru dibuka
		requestAnimationFrame(() => {
			const y = top.current?.getBoundingClientRect().top ?? 0;
			if (y < 0) top.current?.scrollIntoView({ block: 'start' });
		});
	};
	if (inside) {
		const person = picked && inside.people.includes(picked) ? picked : inside.people[0];
		return (
			<div ref={top} className="scroll-mt-24">
				<DivisionTabs divisions={divisions} active={inside.id} onPick={enter} />
				<div data-enco-skip className="w-room is-open" style={roomStyle(inside)} {...pointing((i) => setPicked(inside.people[i]))}><Logo division={inside} /><Crew division={inside} picked={person} /></div>
				<NamePlate member={person} />
				{inside.description ? <p className="mx-auto mt-4 max-w-2xl text-center text-muted-foreground">{inside.description}</p> : null}
				<h3 className="mb-4 mt-8 text-center text-xl font-bold">Semua anggota {inside.label}, {inside.people.length} orang</h3>
				<Cards key={inside.id} division={inside} period={period} />
				<div className="mt-6 flex justify-center">
					<button type="button" onClick={() => enter('')} className="w-button ui-press"><ArrowLeft aria-hidden className="h-4 w-4" /> Kembali ke gedung</button>
				</div>
			</div>
		);
	}
	return (
		<div ref={top} className="w-building scroll-mt-24">
			<svg aria-hidden viewBox="0 0 1000 150" preserveAspectRatio="none" className="w-roof">
				<path d="M250 8H750L1000 132V150H0V132Z" fill="#4e9a62" />
				<path d="M250 8H750L772 19H228Z" fill="#2f7a4b" />
				<path d="M0 132H1000V150H0Z" fill="#edf1f4" />
			</svg>
			{siteLogo ? <img src={thumb(siteLogo, 320)} alt="" width={84} height={84} className="w-crest" /> : null}
			<div className="w-floors">
				{divisions.map((d, i) => (
					<button key={d.id} type="button" onClick={() => enter(d.id)} aria-label={`Masuk ruang ${d.label}, ${groupSize(d)} orang`} className={cn('w-room', (d.isCore || (i === divisions.length - 1 && (divisions.length - divisions.filter((x) => x.isCore).length) % 2 === 1)) && 'is-wide')} style={roomStyle(d)}>
						<Logo division={d} />
						<Crew division={d} />
						<span className="w-plate">{d.label}</span>
					</button>
				))}
			</div>
			<div aria-hidden className="w-lawn" />
		</div>
	);
}

/** Satu foto bersama di depan Saintek. */
function GroupPhoto({ divisions }: { divisions: Division[] }) {
	const box = useRef<HTMLDivElement>(null);
	const { night, sky } = useSky();
	const [perRow, setPerRow] = useState(20);
	const [only, setOnly] = useState('');
	const everyone = useMemo(() => divisions.flatMap((d) => d.people.map((m) => ({ m, d: d.id }))).map((e, i) => ({ ...e, i })), [divisions]);
	const [picked, setPicked] = useState<OrgMember>();
	const person = picked && everyone.some((e) => e.m === picked) ? picked : everyone[0]?.m;
	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const sizes = new ResizeObserver(() => setPerRow(el.clientWidth < 700 ? 9 : 20));
		sizes.observe(el);
		return () => sizes.disconnect();
	}, []);
	const rows: (typeof everyone)[] = [];
	for (let i = 0; i < everyone.length; i += perRow) rows.push(centred(everyone.slice(i, i + perRow)));
	return (
		<div ref={box}>
			<DivisionTabs
				divisions={divisions}
				active={only}
				onPick={(id) => {
					setOnly(only === id ? '' : id);
					if (only !== id) setPicked(divisions.find((d) => d.id === id)?.people[0]);
				}}
			/>
			<div data-enco-skip className={cn('w-crowd', sky)} style={vars({ '--n': rows.length })} {...pointing((i) => { setPicked(everyone[i].m); setOnly(''); })}>
				<Strip places={['path', 'garden', 'saintek', 'path', 'flags', 'path']} night={night} />
				{[...rows].reverse().map((row, i) => (
					<div key={i} className="w-crew" style={vars({ '--i': rows.length - 1 - i, zIndex: i + 1 })}>
						{row.map(({ m, d, i: at }, k) => (
							<button key={memberKey(m, k)} type="button" data-person={at} aria-label={`${m.name}, ${m.position}`} aria-pressed={m === person} className={only && only !== d ? 'is-dim' : undefined}>
								<Person member={m} small />
							</button>
						))}
					</div>
				))}
			</div>
			<NamePlate member={person} />
		</div>
	);
}

/** Kartu semua pengurus, dikelompokkan per divisi; bisa disaring ke satu divisi. */
function CardDeck({ divisions, period }: { divisions: Division[]; period: string }) {
	const [only, setOnly] = useState('');
	const shown = divisions.filter((d) => !only || d.id === only);
	return (
		<>
			<DivisionTabs divisions={divisions} active={only} onPick={setOnly} all />
			<div className="space-y-10">
				{shown.map((d) => (
					<section key={d.id} aria-label={d.label}>
						<h3 className="mb-4 flex items-center gap-3 text-xl font-bold"><Logo division={d} className="h-9 w-9" />{d.label}<span className="text-[15px] font-medium text-muted-foreground">{d.people.length} orang</span></h3>
						<Cards division={d} period={period} />
					</section>
				))}
			</div>
		</>
	);
}

function Row({ member, color }: { member: OrgMember; color: string }) {
	return (
		<li className="w-org" style={vars({ '--w': color })}>
			<span className="w-org-face"><Person member={member} small /></span>
			<span className="min-w-0"><b>{member.name}</b>{role(member.position)}</span>
		</li>
	);
}

/** Bagan bergambar: pengurus inti di atas, divisi di bawahnya. */
function PictureChart({ divisions }: { divisions: Division[] }) {
	const core = divisions.filter((d) => d.isCore);
	const rest = divisions.filter((d) => !d.isCore);
	const [open, setOpen] = useState('');
	const shown = rest.find((d) => d.id === open) ?? rest[0];
	const leaders = core.flatMap((d) => d.leaders);
	const officers = core.flatMap((d) => d.members);
	return (
		<div className="w-chart">
			{leaders.length ? (
				<div className="w-heads" style={{ backgroundImage: `url(${core[0]?.backdrop ?? roomImage('bph')})` }}>
					{leaders.map((m, i) => <figure key={memberKey(m, i)} data-person className={i ? undefined : 'is-first'}><div><Person member={m} /></div><figcaption><b>{m.name}</b>{role(m.position)}</figcaption></figure>)}
				</div>
			) : null}
			{officers.length ? <ul className="w-org-row">{officers.map((m, i) => <Row key={memberKey(m, i)} member={m} color={ROOM_COLOR.bph} />)}</ul> : null}
			{rest.length ? (
				<div role="group" aria-label="Pilih divisi" className="w-branches" style={vars({ '--n': Math.min(rest.length, 6) })}>
					{rest.map((d) => (
						<button key={d.id} type="button" aria-pressed={d === shown} onClick={() => setOpen(d.id)} style={vars({ '--w': ROOM_COLOR[d.room] })}>
							<Logo division={d} /><b>{d.label}</b><span>{groupSize(d)} orang</span>
						</button>
					))}
				</div>
			) : null}
			{shown ? (
				<div aria-live="polite" className="w-branch" style={vars({ '--w': ROOM_COLOR[shown.room] })}>
					<h3>{shown.label}</h3>
					<ul className="w-org-row">{shown.people.map((m, i) => <Row key={memberKey(m, i)} member={m} color={ROOM_COLOR[shown.room]} />)}</ul>
				</div>
			) : null}
		</div>
	);
}

type View = UiConfig['team']['views'][number];
const VIEW: Record<View, { label: string; Icon: typeof Network }> = {
	chart: { label: 'Struktur', Icon: Network },
	building: { label: 'Gedung', Icon: Building2 },
	cards: { label: 'Kartu', Icon: Contact },
	group: { label: 'Foto bersama', Icon: Users },
};
const HINT: Record<View, string> = {
	building: 'Tekan satu ruang untuk masuk, lalu tekan orangnya atau geser jari di atas barisannya.',
	group: 'Tekan orangnya atau geser jari di atas barisannya, atau pilih satu divisi.',
	cards: 'Semua pengurus per divisi. Tekan kartunya untuk membalik.',
	chart: 'Tekan logo divisi untuk melihat orangnya.',
};

/** Struktur organisasi bergambar. Orang, jabatan, dan divisi dari tab Struktur Organisasi. */
export default function Team({ home = false, preview }: { home?: boolean; preview?: UiConfig['team'] }) {
	const { isTenant } = useTenant();
	const { siteName, logoUrl } = usePublicBrand();
	const { config: saved } = useUiConfig();
	const config = preview ?? saved.team;
	const [pickedPeriod, setPickedPeriod] = useState('');
	const { periods, period, groups, logos, loading, failed, retry, retrying } = useOrganization(saved.structure, pickedPeriod);
	const divisions = useMemo<Division[]>(
		() =>
			groups.map((g, i) => {
				const saved = config.rooms.find((r) => r.division === g.label);
				const room = saved?.room ?? (g.isCore ? 'bph' : guessRoom(g.label, i));
				const known = isTenant ? undefined : defaultLogo(g.isCore ? 'bph' : g.label);
				const fallback = known ? roomLogo(known) : '';
				return { ...g, room, backdrop: saved?.image ? thumb(saved.image, 1280) : roomImage(room), logo: config.logos ? logos.get(g.label) || fallback : '', people: [...g.leaders, ...g.members] };
			}),
		[groups, config.rooms, config.logos, logos, isTenant],
	);
	const ready = !loading && divisions.length > 0;
	useEffect(() => {
		if (!ready || home || preview || window.location.hash !== '#structure') return;
		const t = window.setTimeout(() => document.getElementById('structure')?.scrollIntoView({ block: 'start' }), 60);
		return () => window.clearTimeout(t);
	}, [ready, home, preview]);

	const first = config.style === 'classic' ? 'building' : config.style;
	const views: View[] = config.views.includes(first) ? config.views : [first, ...config.views];
	const [picked, setPicked] = useState<string>(() => new URLSearchParams(window.location.search).get('tampilan') ?? '');
	const style = views.find((v) => v === picked) ?? first;
	const show = (view: View) => {
		setPicked(view);
		if (home || preview) return;
		// Alamatnya ikut berganti supaya bentuk yang sedang dibuka bisa dibagikan
		const url = new URL(window.location.href);
		url.searchParams.set('tampilan', view);
		window.history.replaceState(window.history.state, '', url);
	};
	return (
		<section id="structure" className="scroll-mt-20 py-14 sm:py-20">
			<div className="mx-auto max-w-6xl px-4 sm:px-6">
				<PublicSectionHeader eyebrow="Struktur" icon={<Network />} title="Struktur Organisasi" description={`Kepengurusan ${siteName}${period ? ` ${period}` : ''}. ${HINT[style]}`} className="!mb-6" />
				{views.length > 1 ? (
					<div role="group" aria-label="Bentuk struktur organisasi" className="w-modes">
						{views.map((v) => {
							const { label, Icon } = VIEW[v];
							return <button key={v} type="button" aria-pressed={v === style} onClick={() => show(v)} className={cn('ui-chip ui-press', v === style && 'is-active')}><Icon aria-hidden className="h-4 w-4" />{label}</button>;
						})}
					</div>
				) : null}
				{config.periods && periods.length > 1 ? (
					<div className="mx-auto mb-6 w-48">
						<SimpleSelect value={period} onChange={setPickedPeriod} options={periods.map((p) => ({ value: p, label: p }))} className="h-11 rounded-lg bg-card" contentClassName="z-[39]" />
					</div>
				) : null}
				{failed ? (
					<QuerySectionError message="Gagal memuat struktur organisasi. Coba lagi." onRetry={retry} isRetrying={retrying} />
				) : loading ? (
					<div role="status" aria-label="Memuat pengurus" className="aspect-[4/3] animate-pulse rounded-2xl bg-muted" />
				) : !divisions.length ? (
					<p className="py-16 text-center text-muted-foreground">{period ? `Tidak ada data pengurus untuk periode ${period}` : 'Belum ada data pengurus.'}</p>
				) : style === 'group' ? (
					<GroupPhoto key={period} divisions={divisions} />
				) : style === 'cards' ? (
					<CardDeck key={period} divisions={divisions} period={period} />
				) : style === 'chart' ? (
					<PictureChart key={period} divisions={divisions} />
				) : (
					<Building key={period} divisions={divisions} siteLogo={logoUrl} period={period} />
				)}
				{home && ready ? (
					<div className="mt-8 flex justify-center">
						<Link href="/kelembagaan?tampilan=cards#structure" className="w-button ui-press">Lihat semua pengurus <ArrowRight aria-hidden className="h-4 w-4" /></Link>
					</div>
				) : null}
			</div>
		</section>
	);
}
