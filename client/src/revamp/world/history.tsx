import { useTheme } from '@/lib/theme';
import { cutout, thumb } from '@/lib/thumb';
import { cn } from '@/lib/utils';
import type { AboutPageTrackRecordItem } from '@shared/schema';
import type { UiConfig } from '@shared/ui-config';
import { PLACES, type Place } from '@shared/world';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useOrganization } from '../use-organization';
import { useWalkingEnco } from './walking-enco';
import './world.css';

type HistoryConfig = UiConfig['history'];
type Mode = HistoryConfig['modes'][number];

const WALK = import.meta.glob<string>('./img/walk/*.webp', { eager: true, query: '?url', import: 'default' });
const MAP = import.meta.glob<string>('./img/map/*.webp', { eager: true, query: '?url', import: 'default' });

const MODE_LABEL: Record<Mode, string> = { walk: 'Jalan ke samping', map: 'Jalan ke bawah', list: 'Daftar' };
/** Tempat untuk tahun yang belum diatur: bergilir, tanpa toko dan papan berita yang khas halaman lain */
const SPARE = PLACES.filter((p) => !['path', 'store', 'board'].includes(p));

interface Year {
	year: string;
	chair: string;
	divisions: string[];
	place: Place;
	note: string;
	photo: string;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const firstWords = (name: string) => name.toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).slice(0, 2).join(' ');

function useYears(records: AboutPageTrackRecordItem[], config: HistoryConfig): Year[] {
	return useMemo(
		() =>
			[...records]
				.sort((a, b) => parseInt(a.year, 10) - parseInt(b.year, 10))
				.map((r, i) => {
					const extra = config.years.find((y) => y.year === r.year.trim() || y.year === r.year.slice(0, 4));
					return { year: r.year, chair: r.chairpersonName, divisions: r.divisions || [], place: extra?.place ?? SPARE[i % SPARE.length], note: extra?.note ?? '', photo: extra?.photo ?? '' };
				}),
		[records, config.years],
	);
}

/** Foto ketua yang sedang menjabat, bila namanya sama dengan baris terakhir sejarah. */
function useChairPhoto(last?: Year) {
	const { groups } = useOrganization(NO_GROUPS);
	const chair = groups.find((g) => g.isCore)?.leaders[0];
	return last && chair?.imageUrl && firstWords(chair.name) === firstWords(last.chair) ? cutout(chair.imageUrl, 'cut-s') : '';
}
const NO_GROUPS = { groupOrder: [], hiddenGroups: [], defaultPeriod: '' };

function Sign({ item, chairPhoto }: { item: Year; chairPhoto?: string }) {
	return (
		<>
			{item.photo ? <img src={thumb(item.photo, 320)} alt="" loading="lazy" className="w-sign-photo" /> : chairPhoto ? <span className="w-sign-face"><img src={chairPhoto} alt="" loading="lazy" /></span> : null}
			<b>{item.year}</b>
			<p>Ketua: {item.chair}</p>
			<small>{item.divisions.length} divisi</small>
			{item.note ? <em>{item.note}</em> : null}
		</>
	);
}

/** Tombol lompat ke tahun; tahun yang aktif selalu terlihat. */
function YearBar({ years, active, onPick }: { years: Year[]; active: number; onPick: (i: number) => void }) {
	const bar = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const el = bar.current;
		const b = el?.children[active] as HTMLElement | undefined;
		if (el && b) el.scrollTo({ left: b.offsetLeft - el.clientWidth / 2 + b.offsetWidth / 2, behavior: isCalm() ? 'instant' : 'smooth' });
	}, [active]);
	return (
		<div ref={bar} role="group" aria-label="Lompat ke tahun" className="w-years">
			{years.map((y, i) => <button key={`${y.year}-${i}`} type="button" aria-pressed={i === active} onClick={() => onPick(i)}>{y.year}</button>)}
		</div>
	);
}

/** Seret dengan tetikus; layar sentuh memakai geser bawaan. */
function useMouseDrag(ref: RefObject<HTMLElement>, axis: 'x' | 'y') {
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		let start: { p: number; s: number } | null = null;
		const at = (e: PointerEvent) => (axis === 'x' ? e.clientX : e.clientY);
		const prop = axis === 'x' ? 'scrollLeft' : 'scrollTop';
		const down = (e: PointerEvent) => {
			if (e.pointerType === 'mouse' && e.button === 0) start = { p: at(e), s: el[prop] };
		};
		const move = (e: PointerEvent) => {
			if (start) el[prop] = start.s - (at(e) - start.p);
		};
		const up = () => {
			start = null;
		};
		el.addEventListener('pointerdown', down);
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', up);
		return () => {
			el.removeEventListener('pointerdown', down);
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', up);
		};
	}, [ref, axis]);
}

/** Bagian malam dan siang yang perlu dimuat, dan titik terangnya langit. */
function useSky(sky: HistoryConfig['sky']) {
	const { theme } = useTheme();
	const mode = sky === 'theme' ? (theme === 'dark' ? 'night' : 'day') : sky;
	return { mode, light: (progress: number) => (mode === 'journey' ? clamp((progress - 0.3) / 0.36) : mode === 'day' ? 1 : 0) };
}

interface ViewProps {
	years: Year[];
	config: HistoryConfig;
	chairPhoto: string;
}

/** Berjalan ke samping melewati kampus, satu tempat tiap tahun. */
function WalkView({ years, config, chairPhoto }: ViewProps) {
	const [active, setActive] = useState(0);
	const [pad, setPad] = useState(0);
	const scroller = useRef<HTMLDivElement>(null);
	const stage = useRef<HTMLDivElement>(null);
	const enco = useRef<HTMLImageElement>(null);
	const activeRef = useRef(0);
	const step = useWalkingEnco(enco);
	const { mode, light } = useSky(config.sky);
	const n = years.length;
	useMouseDrag(scroller, 'x');

	const range = () => Math.max(0, (scroller.current?.scrollWidth ?? 0) - (scroller.current?.clientWidth ?? 0));
	const jump = (i: number, smooth = true) =>
		scroller.current?.scrollTo({ left: (clamp(i, 0, n - 1) / Math.max(1, n - 1)) * range(), behavior: smooth && !isCalm() ? 'smooth' : 'instant' });

	const paint = () => {
		const el = scroller.current;
		const box = stage.current;
		const tile = el?.querySelector<HTMLElement>('.w-walk-year');
		if (!el || !box || !tile) return;
		const max = range();
		// Muat dalam satu layar: tidak ada yang digeser, Enco berdiri di tahun yang dipilih
		const progress = max ? clamp(el.scrollLeft / max) : activeRef.current / Math.max(1, n - 1);
		const position = progress * (n - 1);
		const t = light(progress);
		if (enco.current) enco.current.style.left = `${(pad + position + 0.5) * tile.offsetWidth - el.scrollLeft}px`;
		box.style.setProperty('--day', String(t));
		box.style.setProperty('--p', String(progress));
		const next = Math.round(position);
		if (next !== activeRef.current) {
			activeRef.current = next;
			setActive(next);
		}
	};
	const paintRef = useRef(paint);
	paintRef.current = paint;

	useEffect(() => {
		const el = scroller.current;
		if (!el) return;
		const sizes = new ResizeObserver(() => {
			const tile = el.querySelector<HTMLElement>('.w-walk-year')?.offsetWidth || 1;
			// Himpunan yang masih muda: jalan kampus biasa mengisi sisa layar di kedua sisi
			setPad(Math.max(0, Math.ceil((el.clientWidth / tile - n) / 2)));
			jump(activeRef.current, false);
			paintRef.current();
		});
		sizes.observe(el);
		return () => sizes.disconnect();
	}, [n]);
	useEffect(() => paintRef.current(), [mode, pad]);

	const pick = (i: number) => {
		if (range()) return jump(i);
		activeRef.current = i;
		setActive(i);
		paintRef.current();
	};
	const cells: (Year | null)[] = [...Array(pad).fill(null), ...years, ...Array(pad).fill(null)];
	const image = (place: Place, time: 'day' | 'night', eager: boolean) => (
		<img key={time} src={WALK[`./img/walk/${place}-${time}.webp`]} alt="" width={735} height={612} loading={eager ? undefined : 'lazy'} decoding="async" draggable={false} className={`is-${time}`} />
	);

	return (
		<>
			<div ref={stage} className={cn('w-walk', `is-${mode}`)}>
				<div aria-hidden className="w-sky"><i className="is-day" /><i className="is-stars" /><i className="is-moon" /><i className="is-sun" /></div>
				<svg aria-hidden viewBox="0 0 2400 300" preserveAspectRatio="none" className="w-hills">
					<path d="M0 300V210L160 170 300 120 420 60 470 50 540 96 700 170 880 190 1040 130 1160 80 1220 74 1300 128 1500 200 1700 160 1850 96 1920 90 2010 140 2200 200 2400 170V300Z" />
					<path d="M0 300V240L200 220 420 180 600 214 800 240 1000 206 1200 190 1420 236 1640 220 1860 184 2100 226 2400 214V300Z" />
				</svg>
				<div
					ref={scroller}
					tabIndex={0}
					role="region"
					aria-label="Sejarah per tahun, geser ke samping"
					className="w-walk-scroll"
					onScroll={() => {
						step(scroller.current?.scrollLeft ?? 0);
						paint();
					}}
					onKeyDown={(e) => {
						const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
						if (!d) return;
						e.preventDefault();
						pick(clamp(active + d, 0, n - 1));
					}}>
					<div className="w-walk-world">
						{cells.map((y, c) => {
							const i = c - pad;
							const at = i / Math.max(1, n - 1);
							return (
								<div key={c} className="w-walk-year">
									{mode !== 'day' && (mode === 'night' || at < 0.9) ? image(y?.place ?? 'path', 'night', c < 4) : null}
									{mode !== 'night' && (mode === 'day' || at > 0.08) ? image(y?.place ?? 'path', 'day', c < 4 && mode === 'day') : null}
									{y ? <article className={cn('w-sign', i === active && 'is-active')}><Sign item={y} chairPhoto={i === n - 1 ? chairPhoto : ''} /></article> : null}
								</div>
							);
						})}
					</div>
				</div>
				{config.enco ? <img ref={enco} src={step.still} alt="" height={360} draggable={false} className="w-walk-enco" /> : null}
			</div>
			<YearBar years={years} active={active} onPick={pick} />
		</>
	);
}

/** Menyusuri jalan setapak dari atas ke bawah. */
function MapView({ years, config, chairPhoto }: ViewProps) {
	const [active, setActive] = useState(0);
	const scroller = useRef<HTMLDivElement>(null);
	const enco = useRef<HTMLImageElement>(null);
	const activeRef = useRef(0);
	const lastTop = useRef(0);
	const step = useWalkingEnco(enco);
	const { mode } = useSky(config.sky);
	const n = years.length;
	const EYE = 0.62;
	const dawn = Math.floor(n * 0.36);
	useMouseDrag(scroller, 'y');

	const tile = () => scroller.current?.querySelector<HTMLElement>('.w-map-year')?.offsetHeight || 1;
	const jump = (i: number, smooth = true) => {
		const el = scroller.current;
		el?.scrollTo({ top: (clamp(i, 0, n - 1) + 0.7) * tile() - el.clientHeight * EYE, behavior: smooth && !isCalm() ? 'smooth' : 'instant' });
	};
	const paint = () => {
		const el = scroller.current;
		if (!el) return;
		const s = (el.scrollTop + el.clientHeight * EYE) / tile();
		// Lengkung jalan pada gambar petanya
		const x = (t: number) => 50 + (1500 / 84) * Math.cos(Math.PI * (t - 0.62));
		const f = s - Math.floor(s);
		const goingLeft = x(s + 0.05) < x(s);
		step(el.scrollTop, el.scrollTop < lastTop.current ? !goingLeft : goingLeft);
		lastTop.current = el.scrollTop;
		if (enco.current) {
			enco.current.style.left = `${x(s)}%`;
			// Lewat di belakang bangunan
			enco.current.style.opacity = f > 0.1 && f < 0.5 ? '0' : '1';
		}
		const next = clamp(Math.floor(s - 0.2), 0, n - 1);
		if (next !== activeRef.current) {
			activeRef.current = next;
			setActive(next);
		}
	};
	const paintRef = useRef(paint);
	paintRef.current = paint;
	useEffect(() => {
		const el = scroller.current;
		if (!el) return;
		const sizes = new ResizeObserver(() => {
			jump(activeRef.current, false);
			paintRef.current();
		});
		sizes.observe(el);
		return () => sizes.disconnect();
	}, [n]);

	const times = (i: number): ('day' | 'night')[] => (mode === 'journey' ? (i < dawn ? ['night'] : i === dawn ? ['day', 'night'] : ['day']) : [mode]);
	return (
		<div className="w-map">
			<div className="w-map-frame">
				<div ref={scroller} tabIndex={0} role="region" aria-label="Peta sejarah, gulir ke bawah" className="w-map-scroll" onScroll={paint}>
					{years.map((y, i) => (
						<div key={`${y.year}-${i}`} className="w-map-year">
							{times(i).map((time) => (
								<img key={time} src={MAP[`./img/map/${y.place}-${i % 2 ? 'b' : 'a'}-${time}.webp`]} alt="" width={840} height={720} loading={i > 1 ? 'lazy' : undefined} decoding="async" draggable={false} />
							))}
							<b style={i % 2 ? { right: '7%' } : { left: '7%' }}>{y.year}</b>
						</div>
					))}
				</div>
				{config.enco ? <img ref={enco} src={step.still} alt="" height={360} draggable={false} className="w-map-enco" /> : null}
			</div>
			<article aria-live="polite" className="w-sign is-large">
				<Sign item={years[active] ?? years[0]} chairPhoto={active === n - 1 ? chairPhoto : ''} />
				<p className="w-sign-divisions">{(years[active] ?? years[0]).divisions.join(', ')}</p>
			</article>
			<YearBar years={years} active={active} onPick={jump} />
		</div>
	);
}

function ListView({ years }: { years: Year[] }) {
	return (
		<div className="w-list">
			{[...years].reverse().map((y, i) => (
				<details key={`${y.year}-${i}`} open={i === 0}>
					<summary>
						<b>{y.year}</b>
						<span><strong>{y.chair}</strong>{y.note || `${y.divisions.length} divisi`}</span>
					</summary>
					<ul>{y.divisions.map((d) => <li key={d} className="ui-tag">{d}</li>)}</ul>
					{y.photo ? <img src={thumb(y.photo, 640)} alt={`Kegiatan ${y.year}`} loading="lazy" /> : null}
				</details>
			))}
		</div>
	);
}

/** Sejarah ketua dan divisi dalam bentuk yang dipilih di dashboard; pengunjung bisa berganti bentuk. */
export default function History({ records, config }: { records: AboutPageTrackRecordItem[]; config: HistoryConfig }) {
	const years = useYears(records, config);
	const chairPhoto = useChairPhoto(years[years.length - 1]);
	const [picked, setPicked] = useState<Mode | null>(null);
	const mode = picked && config.modes.includes(picked) ? picked : config.modes[0];
	if (!years.length) return null;
	const View = mode === 'walk' ? WalkView : MapView;
	return (
		<div className="w-history">
			{config.modes.length > 1 ? (
				<div role="group" aria-label="Bentuk sejarah" className="w-modes">
					{config.modes.map((m) => <button key={m} type="button" aria-pressed={m === mode} onClick={() => setPicked(m)} className={cn('ui-chip ui-press', m === mode && 'is-active')}>{MODE_LABEL[m]}</button>)}
				</div>
			) : null}
			{mode === 'list' ? <ListView years={years} /> : <View key={mode} years={years} config={config} chairPhoto={chairPhoto} />}
		</div>
	);
}
